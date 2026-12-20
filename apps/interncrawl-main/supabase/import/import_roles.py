#!/usr/bin/env python3
"""Real import. Adds firms and roles from roles_clean.json to Supabase.
Safe to re-run: firms are matched by name and roles by link, so existing ones are
updated and nothing is duplicated. It never deletes anything. Roles are marked
unverified. Needs --run, otherwise it refuses.   Usage: python3 import_roles.py roles_clean.json --run
"""
import json, sys, os, urllib.request

if "--run" not in sys.argv: sys.exit("Add --run to actually import (use dry_run.py to rehearse).")
ENV = os.path.join(os.path.dirname(__file__), "..", "..", ".env.local")
env = dict(l.strip().split("=", 1) for l in open(ENV) if "=" in l and not l.startswith("#"))
URL, KEY = env["SUPABASE_URL"].rstrip("/"), env["SUPABASE_SERVICE_ROLE_KEY"]

def call(method, path, body=None, prefer=None):
    h = {"apikey": KEY, "Authorization": f"Bearer {KEY}", "Content-Type": "application/json"}
    if prefer: h["Prefer"] = prefer
    req = urllib.request.Request(f"{URL}/rest/v1/{path}", method=method, headers=h,
                                 data=json.dumps(body).encode() if body is not None else None)
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            t = r.read().decode(); return json.loads(t) if t else None
    except urllib.error.HTTPError as e:
        sys.exit(f"FAILED {method} {path}: {e.code} {e.read().decode()[:400]}")

data = json.load(open(sys.argv[1]))
have = {f["name"]: f["id"] for f in call("GET", "firms?select=id,name")}
new_firms = [f for f in data["firms"] if f["name"] not in have]
if new_firms:
    for f in call("POST", "firms", new_firms, "return=representation"): have[f["name"]] = f["id"]
print(f"Firms: {len(new_firms)} added, {len(data['firms']) - len(new_firms)} already there")

ROLE_KEYS = ["title","type","status","locations","opens_on","deadline","deadline_type","date_certainty",
             "apply_url","source_note","verified","last_checked_on","cv_requirement",
             "cover_letter_requirement","eligibility","stages","offers_out"]
existing = {r["apply_url"]: r["id"] for r in call("GET", "roles?select=id,apply_url")}
add, upd = [], []
for r in data["roles"]:
    row = {k: r[k] for k in ROLE_KEYS}; row["firm_id"] = have[r["firm"]]
    (upd if r["apply_url"] in existing else add).append((r, row))
ids = {}
for i in range(0, len(add), 50):
    chunk = add[i:i+50]
    out = call("POST", "roles", [row for _, row in chunk], "return=representation")
    for (r, _), o in zip(chunk, out): ids[r["apply_url"]] = o["id"]
for r, row in upd:
    row.pop("verified")  # never un-verify or re-verify something you already reviewed
    call("PATCH", f"roles?id=eq.{existing[r['apply_url']]}", row); ids[r["apply_url"]] = existing[r["apply_url"]]
print(f"Roles: {len(add)} added, {len(upd)} updated")

notes = [{"role_id": ids[r["apply_url"]], "notes": r["admin_notes"]} for r in data["roles"] if r["admin_notes"]]
for i in range(0, len(notes), 50):
    call("POST", "role_admin_notes?on_conflict=role_id", notes[i:i+50], "resolution=merge-duplicates")
print(f"Admin notes: {len(notes)} saved")
