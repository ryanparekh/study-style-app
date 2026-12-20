#!/usr/bin/env python3
"""Turns the Application List Data sheet (exported as CSV) into a clean file
that matches the InternCrawl database. Reads a CSV, writes JSON. It never
touches Supabase.

Usage:  python3 build_clean_copy.py sheet_export.csv roles_clean.json
Export the sheet with: File > Download > Comma-separated values (.csv)
"""
import csv, json, re, sys
from datetime import datetime
from urllib.parse import urlparse

NA = "data not present"
TYPES = {"spring week": "spring_week", "summer internship": "summer_internship",
         "placement": "placement", "insight": "insight",
         "off-cycle internship": "off_cycle", "off-cycle": "off_cycle"}
# Roles whose "offers out" tag we deliberately leave off (opened 17 Dec, still early).
NO_OFFERS_TAG = {"william blair"}

def blank(s):
    s = (s or "").strip()
    return None if (not s or s.lower() == NA) else s

def to_date(s):
    s = blank(s)
    if not s: return None
    try: return datetime.strptime(s, "%d %b %Y").date().isoformat()
    except ValueError: return None

def req(s):
    s = (blank(s) or "").lower()
    return "required" if s == "yes" else "not_required" if s == "no" else "unknown"

def site_type(url):
    u = (url or "").lower()
    host = urlparse(u).netloc
    if "myworkdayjobs" in host: return "workday"
    if "oraclecloud" in host: return "oracle"
    if "greenhouse" in host or "gh_jid" in u: return "greenhouse"
    if "lever.co" in host: return "lever"
    if "smartrecruiters" in host: return "smartrecruiters"
    return "custom" if host else "unknown"

def main(src, dst):
    rows = list(csv.DictReader(open(src, newline="", encoding="utf-8")))
    firms, roles, notes, problems = {}, [], [], []
    for n, r in enumerate(rows, start=2):
        company = blank(r["Company"]); title = blank(r["Job title"])
        if not company or not title:
            problems.append(f"row {n}: missing company or title"); continue
        rtype = TYPES.get((blank(r["Role type"]) or "").lower(), "other")
        dtype_raw = (blank(r["Deadline type"]) or "").lower()
        dtype = {"rolling": "rolling", "specific date": "fixed"}.get(dtype_raw, "unknown")
        deadline = to_date(r["Deadline date"]) if dtype == "fixed" else None
        if dtype == "fixed" and not deadline:
            problems.append(f"row {n}: fixed deadline but no valid date"); dtype = "unknown"
        link = blank(r["Link to the company's job post"])
        if not link: problems.append(f"row {n}: no link")
        locs = [x.strip() for x in (blank(r["Location (UK)"]) or "").split(";") if x.strip()]
        stages = [x.strip() for x in (blank(r["Application stages"]) or "").split(">") if x.strip()]
        extra = r["Additional information"] or ""
        elig = next((s.split(":", 1)[1].strip() for s in extra.split(" | ")
                     if s.startswith("Eligibility:")), None)
        offers = (r["Latest stage"] or "").strip().lower().startswith("offers out") \
                 and company.lower() not in NO_OFFERS_TAG
        firms.setdefault(company, {"name": company, "careers_url": None, "sector": None,
                                   "site_type": site_type(link)})
        roles.append({
            "firm": company, "title": title, "type": rtype, "status": "live",
            "locations": locs, "opens_on": to_date(r["Opening date"]),
            "deadline": deadline, "deadline_type": dtype, "date_certainty": "expected",
            "apply_url": link, "source_note": None, "verified": False,
            "last_checked_on": to_date(r["Date checked"]),
            "cv_requirement": req(r["CV required?"]),
            "cover_letter_requirement": req(r["Cover letter required?"]),
            "eligibility": elig, "stages": stages, "offers_out": offers,
            "admin_notes": extra.strip() or None, "sheet_row": n})
    out = {"firms": list(firms.values()), "roles": roles}
    json.dump(out, open(dst, "w"), indent=2, ensure_ascii=False)
    print(f"{len(out['firms'])} firms, {len(roles)} roles -> {dst}")
    for p in problems: print("PROBLEM:", p)

if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
