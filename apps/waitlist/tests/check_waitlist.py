#!/usr/bin/env python3
"""Waitlist permission check. Needs only Python 3.

Run from apps/waitlist:   python3 tests/check_waitlist.py
Run migration 005 first. Uses the keys in apps/interncrawl/.env.local, makes
its own temporary rows/user, prints PASS/FAIL, and deletes everything after.
"""
import json, os, sys, urllib.request, urllib.error, uuid

HERE = os.path.dirname(os.path.abspath(__file__))
env = {}
with open(os.path.join(HERE, "..", "..", "interncrawl", ".env.local")) as f:
    for line in f:
        line = line.strip()
        if line and not line.startswith("#") and "=" in line:
            k, v = line.split("=", 1)
            env[k.strip()] = v.strip().strip('"').strip("'")
URL = env.get("SUPABASE_URL", "").rstrip("/")
ANON, SERVICE = env.get("SUPABASE_ANON_KEY", ""), env.get("SUPABASE_SERVICE_ROLE_KEY", "")
if not (URL and ANON and SERVICE):
    sys.exit("Fill in all three values in apps/interncrawl/.env.local first.")


def call(method, path, key, token=None, body=None, prefer=None):
    headers = {"apikey": key, "Authorization": "Bearer " + (token or key), "Content-Type": "application/json"}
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


def svc(method, path, body=None):
    return call(method, path, SERVICE, body=body, prefer="return=representation")


results = []
def check(name, ok, detail=""):
    results.append(ok)
    print(("PASS  " if ok else "FAIL  ") + name + ("" if ok else f"   -> {detail}"))


run = uuid.uuid4().hex[:8]
email = f"waitlist-test-{run}@example.com"
good = {"full_name": "Test Person", "email": email, "year_of_study": "2nd year",
        "interested_apps": ["interncrawl", "duedash"], "consented": True}
user_id = None

try:
    s, r = call("POST", "/rest/v1/waitlist", ANON, body=good, prefer="return=minimal")
    check("visitor (not signed in) can join the waitlist", s == 201, (s, r))

    s, r = call("GET", "/rest/v1/waitlist?select=email", ANON)
    check("visitor cannot read the waitlist", s in (401, 403) or r == [], (s, r))

    s, r = svc("GET", f"/rest/v1/waitlist?email=eq.{email}")
    check("entry was stored with consent and no launch emails yet",
          s == 200 and len(r) == 1 and r[0]["consented"] is True and r[0]["notified_apps"] == [] and r[0]["unsubscribed_at"] is None, r)

    s, r = call("POST", "/rest/v1/waitlist", ANON, body={**good, "email": email.upper(), "full_name": "Dupe"}, prefer="return=minimal")
    s2, r2 = svc("GET", f"/rest/v1/waitlist?email=ilike.{email}")
    check("same email (any capitalisation) is rejected as a duplicate", s == 409 and len(r2) == 1, (s, r, r2))

    s, r = call("POST", "/rest/v1/waitlist", ANON, body={**good, "email": f"b-{email}", "consented": False}, prefer="return=minimal")
    check("cannot join without consent", s >= 400, (s, r))
    s, r = call("POST", "/rest/v1/waitlist", ANON, body={**good, "email": f"c-{email}", "interested_apps": []}, prefer="return=minimal")
    check("cannot join with no apps picked", s >= 400, (s, r))
    s, r = call("POST", "/rest/v1/waitlist", ANON, body={**good, "email": "not-an-email"}, prefer="return=minimal")
    check("cannot join with an invalid email", s >= 400, (s, r))
    s, r = call("POST", "/rest/v1/waitlist", ANON, body={**good, "email": f"d-{email}", "notified_apps": ["interncrawl"]}, prefer="return=minimal")
    check("visitor cannot set the launch-email fields", s >= 400, (s, r))

    call("PATCH", f"/rest/v1/waitlist?email=eq.{email}", ANON, body={"full_name": "hacked"})
    call("DELETE", f"/rest/v1/waitlist?email=eq.{email}", ANON)
    s, r = svc("GET", f"/rest/v1/waitlist?email=eq.{email}")
    check("visitor cannot edit or delete entries", len(r) == 1 and r[0]["full_name"] == "Test Person", r)

    # a signed-in student gets no extra powers over the list
    pw = "Test-" + uuid.uuid4().hex
    s, u = call("POST", "/auth/v1/admin/users", SERVICE, body={"email": f"wl-user-{run}@example.com", "password": pw, "email_confirm": True})
    user_id = u["id"]
    s, t = call("POST", "/auth/v1/token?grant_type=password", ANON, body={"email": f"wl-user-{run}@example.com", "password": pw})
    tok = t["access_token"]
    s, r = call("GET", "/rest/v1/waitlist?select=email", ANON, token=tok)
    check("signed-in student cannot read the waitlist either", s in (401, 403) or r == [], (s, r))
    call("DELETE", f"/rest/v1/waitlist?email=eq.{email}", ANON, token=tok)
    s, r = svc("GET", f"/rest/v1/waitlist?email=eq.{email}")
    check("signed-in student cannot delete entries", len(r) == 1, r)
finally:
    svc("DELETE", f"/rest/v1/waitlist?email=ilike.*{run}*")
    if user_id:
        call("DELETE", f"/auth/v1/admin/users/{user_id}", SERVICE)
    print("\n(cleaned up test rows and user)")

passed = sum(results)
print(f"\n{passed}/{len(results)} checks passed")
sys.exit(0 if results and passed == len(results) else 1)
