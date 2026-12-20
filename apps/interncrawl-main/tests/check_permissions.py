#!/usr/bin/env python3
"""InternCrawl permission check. Needs only Python 3 (no installs).

Run from apps/interncrawl-main:   python3 tests/check_permissions.py

It creates its own temporary users and firm, tries things each kind of user
should and should not be able to do, prints PASS/FAIL for each, then deletes
everything it created. Run migrations 001-003 first. Seed is not needed.
"""
import json, os, sys, time, urllib.request, urllib.error, uuid

HERE = os.path.dirname(os.path.abspath(__file__))
env = {}
with open(os.path.join(HERE, "..", ".env.local")) as f:
    for line in f:
        line = line.strip()
        if line and not line.startswith("#") and "=" in line:
            k, v = line.split("=", 1)
            env[k.strip()] = v.strip().strip('"').strip("'")
URL = env.get("SUPABASE_URL", "").rstrip("/")
ANON, SERVICE = env.get("SUPABASE_ANON_KEY", ""), env.get("SUPABASE_SERVICE_ROLE_KEY", "")
if not (URL and ANON and SERVICE):
    sys.exit("Fill in all three values in apps/interncrawl-main/.env.local first.")


def call(method, path, key, token=None, body=None, prefer=None):
    headers = {"apikey": key, "Authorization": "Bearer " + (token or key),
               "Content-Type": "application/json"}
    if prefer:
        headers["Prefer"] = prefer
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(URL + path, data=data, method=method, headers=headers)
    try:
        with urllib.request.urlopen(req) as r:
            raw = r.read()
            return r.status, (json.loads(raw) if raw else None)
    except urllib.error.HTTPError as e:
        raw = e.read()
        try:
            return e.code, json.loads(raw)
        except Exception:
            return e.code, raw.decode()


def svc(method, path, body=None, prefer="return=representation"):
    return call(method, path, SERVICE, body=body, prefer=prefer)


results = []
def check(name, ok, detail=""):
    results.append(ok)
    print(("PASS  " if ok else "FAIL  ") + name + ("" if ok else f"   -> {detail}"))


run = uuid.uuid4().hex[:8]
password = "Test-" + uuid.uuid4().hex
users = {}   # name -> {id, email, token}
created_firm = None

try:
    # ---- create users (service role), sign them in (anon key, like the real app)
    for name in ("admin", "alice", "bob"):
        email = f"interncrawl-test-{name}-{run}@example.com"
        s, u = call("POST", "/auth/v1/admin/users", SERVICE,
                    body={"email": email, "password": password, "email_confirm": True,
                          "user_metadata": {"full_name": f"Test {name.title()}"}})
        if s >= 300:
            sys.exit(f"Could not create test user ({s}): {u}")
        users[name] = {"id": u["id"], "email": email}
    time.sleep(1)  # let the profile trigger finish

    for name, u in users.items():
        s, r = call("POST", "/auth/v1/token?grant_type=password", ANON,
                    body={"email": u["email"], "password": password})
        check(f"{name} can sign in with email + password", s == 200, r)
        u["token"] = r.get("access_token") if isinstance(r, dict) else None

    def as_user(name, method, path, body=None, prefer="return=representation"):
        return call(method, path, ANON, token=users[name]["token"], body=body, prefer=prefer)

    # ---- profiles created automatically
    for name, u in users.items():
        s, r = svc("GET", f"/rest/v1/profiles?id=eq.{u['id']}")
        check(f"profile row auto-created for {name}", s == 200 and len(r) == 1 and r[0]["is_admin"] is False, r)

    for name in ("alice", "bob"):
        s, r = svc("GET", f"/rest/v1/profiles?id=eq.{users[name]['id']}")
        check(f"sign-up name copied into profile for {name}", s == 200 and r and r[0].get("full_name") == f"Test {name.title()}", r)

    # make 'admin' an admin (this is what your one-line SQL does)
    svc("PATCH", f"/rest/v1/profiles?id=eq.{users['admin']['id']}", {"is_admin": True})

    # ---- test data via service role
    s, f = svc("POST", "/rest/v1/firms", {"name": "TEST FIRM (script " + run + ")", "site_type": "custom"})
    created_firm = f[0]["id"]
    base = {"firm_id": created_firm, "type": "summer_internship", "status": "live"}
    s, r1 = svc("POST", "/rest/v1/roles", {**base, "title": "verified role", "verified": True})
    s, r2 = svc("POST", "/rest/v1/roles", {**base, "title": "unverified role", "verified": False})
    verified_id, unverified_id = r1[0]["id"], r2[0]["id"]

    # ---- not signed in
    s, r = call("GET", "/rest/v1/firms", ANON)
    check("not-signed-in visitor cannot read firms", not (s == 200 and r), (s, r))

    # ---- student reading
    s, r = as_user("alice", "GET", f"/rest/v1/firms?id=eq.{created_firm}")
    check("student can read firms", s == 200 and len(r) == 1, (s, r))
    s, r = as_user("alice", "GET", f"/rest/v1/roles?firm_id=eq.{created_firm}")
    titles = sorted(x["title"] for x in r) if s == 200 else r
    check("student sees verified role but NOT the unverified one", titles == ["verified role"], titles)
    s, r = as_user("admin", "GET", f"/rest/v1/roles?firm_id=eq.{created_firm}")
    check("admin sees both verified and unverified roles", s == 200 and len(r) == 2, (s, r))

    # ---- student writing to admin-only tables
    s, r = as_user("alice", "POST", "/rest/v1/firms", {"name": "hacked firm"})
    check("student cannot create a firm", s >= 400, (s, r))
    s, r = as_user("alice", "POST", "/rest/v1/roles", {**base, "title": "student role"})
    check("student cannot create a role", s >= 400, (s, r))
    s, r = as_user("alice", "POST", "/rest/v1/role_history", {"firm_id": created_firm, "title": "x"})
    check("student cannot create role_history", s >= 400, (s, r))
    as_user("alice", "PATCH", f"/rest/v1/roles?id=eq.{verified_id}", {"title": "defaced"})
    as_user("alice", "DELETE", f"/rest/v1/roles?id=eq.{verified_id}")
    as_user("alice", "DELETE", f"/rest/v1/firms?id=eq.{created_firm}")
    s, r = svc("GET", f"/rest/v1/roles?id=eq.{verified_id}")
    check("student cannot edit or delete roles/firms", len(r) == 1 and r[0]["title"] == "verified role", r)

    # ---- admin writing
    s, r = as_user("admin", "POST", "/rest/v1/roles", {**base, "title": "admin-made role", "verified": True})
    check("admin can create a role", s == 201 and r[0]["created_by"] is None, (s, r))
    s, r = as_user("admin", "PATCH", f"/rest/v1/roles?id=eq.{unverified_id}", {"verified": True})
    check("admin can edit (verify) a role", s == 200 and len(r) == 1, (s, r))
    s, r = as_user("admin", "POST", "/rest/v1/role_history", {"firm_id": created_firm, "title": "past", "year": 2025})
    check("admin can create role_history", s == 201, (s, r))
    s, r = as_user("alice", "GET", f"/rest/v1/role_history?firm_id=eq.{created_firm}")
    check("student can read role_history", s == 200 and len(r) == 1, (s, r))
    as_user("admin", "PATCH", f"/rest/v1/roles?id=eq.{unverified_id}", {"verified": False})  # restore

    # ---- profiles
    s, r = as_user("alice", "GET", "/rest/v1/profiles")
    check("student sees only their own profile", s == 200 and [x["id"] for x in r] == [users["alice"]["id"]], (s, r))
    s, r = as_user("alice", "PATCH", f"/rest/v1/profiles?id=eq.{users['alice']['id']}",
                   {"year_of_study": "2nd year", "target_roles": ["summer_internship"]})
    check("student can update own year/targets", s == 200 and len(r) == 1, (s, r))
    s, r = as_user("alice", "PATCH", f"/rest/v1/profiles?id=eq.{users['alice']['id']}", {"full_name": "Alice Renamed"})
    check("student can update their own full name", s == 200 and len(r) == 1 and r[0]["full_name"] == "Alice Renamed", (s, r))
    s, r = as_user("alice", "PATCH", f"/rest/v1/profiles?id=eq.{users['alice']['id']}", {"is_admin": True})
    s2, r2 = svc("GET", f"/rest/v1/profiles?id=eq.{users['alice']['id']}")
    check("student CANNOT make themselves admin", r2[0]["is_admin"] is False, (s, r, r2))
    as_user("alice", "PATCH", f"/rest/v1/profiles?id=eq.{users['bob']['id']}", {"year_of_study": "hacked", "full_name": "hacked"})
    s, r = svc("GET", f"/rest/v1/profiles?id=eq.{users['bob']['id']}")
    check("student cannot edit someone else's profile", r[0]["year_of_study"] != "hacked" and r[0]["full_name"] != "hacked", r)

    # ---- watchlist
    s, r = as_user("alice", "POST", "/rest/v1/watchlist", {"user_id": users["alice"]["id"], "firm_id": created_firm})
    check("student can follow a firm", s == 201, (s, r))
    s, r = as_user("bob", "GET", "/rest/v1/watchlist")
    check("other student cannot see that watchlist", s == 200 and r == [], (s, r))
    s, r = as_user("bob", "POST", "/rest/v1/watchlist", {"user_id": users["alice"]["id"], "firm_id": created_firm})
    check("student cannot write to someone else's watchlist", s >= 400, (s, r))

    # ---- applications
    s, r = as_user("alice", "POST", "/rest/v1/applications",
                   {"user_id": users["alice"]["id"], "role_id": verified_id, "stage": "applied"})
    check("student can save an application to a verified role", s == 201, (s, r))
    app_id = r[0]["id"] if s == 201 else None
    s, r = as_user("alice", "POST", "/rest/v1/applications",
                   {"user_id": users["alice"]["id"], "firm_name": "My Own Firm", "title": "Intern",
                    "type": "summer_internship", "locations": ["Bristol", "Leeds"], "extracted_from_link": True,
                    "extraction_status": "partial", "apply_url": "https://example.com/x"})
    check("student can add their own role (stays in applications)", s == 201, (s, r))
    s, r = svc("GET", f"/rest/v1/roles?title=eq.Intern&firm_id=eq.{created_firm}")
    check("student-added role did NOT go into roles table", r == [], r)
    s, r = as_user("alice", "POST", "/rest/v1/applications",
                   {"user_id": users["alice"]["id"], "role_id": unverified_id})
    check("student cannot attach an application to an unverified role", s >= 400, (s, r))
    s, r = as_user("bob", "GET", "/rest/v1/applications")
    check("other student cannot see those applications", s == 200 and r == [], (s, r))
    s, r = as_user("bob", "POST", "/rest/v1/applications", {"user_id": users["alice"]["id"], "firm_name": "x", "title": "y"})
    check("student cannot create an application as someone else", s >= 400, (s, r))
    if app_id:
        as_user("bob", "PATCH", f"/rest/v1/applications?id=eq.{app_id}", {"stage": "offer"})
        as_user("bob", "DELETE", f"/rest/v1/applications?id=eq.{app_id}")
        s, r = svc("GET", f"/rest/v1/applications?id=eq.{app_id}")
        check("other student cannot edit or delete it", len(r) == 1 and r[0]["stage"] == "applied", r)
        s, r = as_user("alice", "PATCH", f"/rest/v1/applications?id=eq.{app_id}", {"stage": "online_test", "notes": "hi"})
        check("student can update their own application", s == 200 and len(r) == 1, (s, r))

finally:
    # ---- clean up everything the script made
    if created_firm:
        svc("DELETE", f"/rest/v1/firms?id=eq.{created_firm}")
    for u in users.values():
        call("DELETE", f"/auth/v1/admin/users/{u['id']}", SERVICE)
    print("\n(cleaned up temporary users and firm)")

passed = sum(results)
print(f"\n{passed}/{len(results)} checks passed")
sys.exit(0 if results and passed == len(results) else 1)
