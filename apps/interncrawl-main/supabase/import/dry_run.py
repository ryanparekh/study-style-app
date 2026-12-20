#!/usr/bin/env python3
"""Dry run: checks roles_clean.json against the database rules and READS
Supabase to look for existing firms/roles. It sends only GET requests, so
it cannot change anything.   Usage: python3 dry_run.py roles_clean.json
"""
import json, sys, re, urllib.request, urllib.parse, os
from datetime import date

ENV = os.path.join(os.path.dirname(__file__), "..", "..", ".env.local")
env = dict(l.strip().split("=", 1) for l in open(ENV) if "=" in l and not l.startswith("#"))
URL, KEY = env["SUPABASE_URL"].rstrip("/"), env["SUPABASE_SERVICE_ROLE_KEY"]

def get(path):
    req = urllib.request.Request(f"{URL}/rest/v1/{path}", method="GET",
        headers={"apikey": KEY, "Authorization": f"Bearer {KEY}"})
    try:
        with urllib.request.urlopen(req, timeout=30) as r: return json.load(r)
    except urllib.error.HTTPError as e:
        return {"error": e.code, "body": e.read().decode()[:300]}

TYPES = {"spring_week","summer_internship","placement","insight","off_cycle","graduate","other"}
DT = {"fixed","rolling","unknown"}; REQ = {"required","not_required","unknown"}
SITE = {"greenhouse","lever","smartrecruiters","workday","oracle","custom","unknown"}

data = json.load(open(sys.argv[1]))
firms, roles = data["firms"], data["roles"]
errors = []
names = [f["name"] for f in firms]
if len(names) != len(set(names)): errors.append("duplicate firm names in file")
for f in firms:
    if f["site_type"] not in SITE: errors.append(f"firm {f['name']}: bad site_type")
seen = set()
for r in roles:
    tag = f"row {r['sheet_row']} ({r['firm']} / {r['title'][:30]})"
    if r["firm"] not in names: errors.append(f"{tag}: firm missing")
    if r["type"] not in TYPES: errors.append(f"{tag}: bad type {r['type']}")
    if r["deadline_type"] not in DT: errors.append(f"{tag}: bad deadline_type")
    if r["cv_requirement"] not in REQ or r["cover_letter_requirement"] not in REQ: errors.append(f"{tag}: bad requirement")
    if r["deadline_type"] == "fixed" and not r["deadline"]: errors.append(f"{tag}: fixed but no date")
    if r["deadline_type"] != "fixed" and r["deadline"]: errors.append(f"{tag}: date on non-fixed")
    if not r["apply_url"] or not re.match(r"https?://", r["apply_url"]): errors.append(f"{tag}: bad link")
    for k in ("opens_on", "deadline", "last_checked_on"):
        if r[k]: date.fromisoformat(r[k])
    key = (r["firm"].lower(), r["title"].lower(), r["apply_url"])
    if key in seen: errors.append(f"{tag}: duplicate in file")
    seen.add(key)

print(f"File: {len(firms)} firms, {len(roles)} roles. File problems: {len(errors)}")
for e in errors: print("  FILE PROBLEM:", e)

# Read-only look at Supabase
cols = get("roles?select=stages,offers_out,type&limit=1")
if isinstance(cols, dict) and "error" in cols:
    print("Database check: roles table does not have the 008 columns?", cols); sys.exit(1)
print("Database: migration 008 columns present (stages, offers_out).")
notes = get("role_admin_notes?select=role_id&limit=1")
print("Database: role_admin_notes table", "present" if not isinstance(notes, dict) else f"MISSING {notes}")
ex_firms = get("firms?select=id,name"); ex_roles = get("roles?select=id,title,apply_url,verified,firm_id")
print(f"Already in Supabase: {len(ex_firms)} firms, {len(ex_roles)} roles")
have = {f["name"].lower(): f["id"] for f in ex_firms}
clash = [n for n in names if n.lower() in have]
print(f"Firms in the file that already exist: {len(clash)} {clash[:10]}")
urls = {r["apply_url"] for r in ex_roles}
dup = [r for r in roles if r["apply_url"] in urls]
print(f"Roles in the file whose link already exists: {len(dup)}")
for r in ex_roles[:20]: print("  existing role:", r["title"][:50], "| verified:", r["verified"])
print("\nWould create:", len([n for n in names if n.lower() not in have]), "firms,",
      len(roles) - len(dup), "roles (all unverified), plus admin notes for",
      sum(1 for r in roles if r["admin_notes"] and r["apply_url"] not in urls), "roles.")
print("Nothing was written.")
