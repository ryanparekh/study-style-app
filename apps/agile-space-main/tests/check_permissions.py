#!/usr/bin/env python3
"""Agile Space and Whiteboard permission check. Needs only Python 3 (no installs).

Run from apps/agile-space-main:   python3 tests/check_permissions.py

Run migrations 001 to 008 first. It makes temporary students, two groups and an
outsider, tries what each should and should not be able to do (files included),
prints PASS/FAIL for each, then deletes everything it made. It never prints keys.

Keys come from apps/agile-space-main/.env.local or, if that isn't there, from
apps/interncrawl-main/.env.local (both apps share one Supabase project).
"""
import json, os, sys, time, urllib.request, urllib.error, urllib.parse, uuid
from concurrent.futures import ThreadPoolExecutor

HERE = os.path.dirname(os.path.abspath(__file__))
env = {}
for path in (os.path.join(HERE, "..", ".env.local"), os.path.join(HERE, "..", "..", "interncrawl-main", ".env.local")):
    if os.path.exists(path):
        with open(path) as f:
            for line in f:
                line = line.strip()
                if line and not line.startswith("#") and "=" in line:
                    k, v = line.split("=", 1)
                    env.setdefault(k.strip(), v.strip().strip('"').strip("'"))
        if all(env.get(k) for k in ("SUPABASE_URL", "SUPABASE_ANON_KEY", "SUPABASE_SERVICE_ROLE_KEY")):
            break
        env = {}
URL = env.get("SUPABASE_URL", "").rstrip("/")
ANON, SERVICE = env.get("SUPABASE_ANON_KEY", ""), env.get("SUPABASE_SERVICE_ROLE_KEY", "")
if not (URL and ANON and SERVICE):
    sys.exit("Fill in all three Supabase values in apps/agile-space-main/.env.local first.")


def call(method, path, key, token=None, body=None, prefer=None, raw=None, ctype="application/json"):
    headers = {"apikey": key, "Authorization": "Bearer " + (token or key)}
    if body is not None or raw is not None:  # Supabase refuses a JSON request with nothing in it
        headers["Content-Type"] = ctype
    if prefer:
        headers["Prefer"] = prefer
    data = raw if raw is not None else (json.dumps(body).encode() if body is not None else None)
    req = urllib.request.Request(URL + path, data=data, method=method, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            status, out = r.status, r.read()
    except urllib.error.HTTPError as e:
        status, out = e.code, e.read()
    try:
        return status, (json.loads(out) if out else None)
    except Exception:
        return status, out


REP = "return=representation"
def svc(method, path, body=None):
    return call(method, "/rest/v1/" + path, SERVICE, body=body, prefer=REP)

s, r = svc("GET", "whiteboards?select=id&limit=1")
if s != 200:
    sys.exit("The new tables aren't there yet. Run migrations 001 to 005 in Supabase first.")
s, r = call("GET", "/storage/v1/bucket/whiteboard-files", SERVICE)
if s != 200:
    sys.exit("The file storage isn't there yet. Run migration 005 in Supabase first.")

s, r = svc("GET", "agile_polls?select=id&limit=1")
if s != 200:
    sys.exit("The polls aren't there yet. Run 007_ask_the_group.sql in Supabase first.")

s, r = svc("GET", "agile_handin?select=group_id&limit=1")
if s != 200:
    sys.exit("The Board buttons aren't there yet. Run 008_board_buttons.sql in Supabase first.")

results = []
def check(name, ok, detail=""):
    results.append(bool(ok))
    print(("PASS  " if ok else "FAIL  ") + name + ("" if ok else f"   -> {str(detail)[:300]}"))

run = uuid.uuid4().hex[:8]
password = "Test-" + uuid.uuid4().hex
users, groups, boards = {}, [], []

def new_user(name):
    s, u = call("POST", "/auth/v1/admin/users", SERVICE, body={
        "email": f"agile-test-{name}-{run}@example.com", "password": password, "email_confirm": True,
        "user_metadata": {"full_name": f"{name.title()} Test"}})
    if s >= 300:
        raise RuntimeError(f"Could not create a test student ({s}): {u}")
    users[name] = {"id": u["id"], "email": u["email"]}

def uid(name):
    return users[name]["id"]

# Do something as a student ("nobody" = not signed in), through the same doors the app uses.
def rest(name, method, path, body=None, prefer=REP):
    return call(method, "/rest/v1/" + path, ANON, token=None if name == "nobody" else users[name]["token"], body=body, prefer=prefer)
def rpc(name, fn, **args):
    return rest(name, "POST", "rpc/" + fn, args)
def upload(name, bucket, path, data=b"%PDF-1.4 test", ctype="application/pdf"):
    return call("POST", f"/storage/v1/object/{bucket}/{urllib.parse.quote(path)}", ANON,
                token=None if name == "nobody" else users[name]["token"], raw=data, ctype=ctype)
def can_open(name, bucket, path):
    s, r = call("POST", f"/storage/v1/object/sign/{bucket}/{urllib.parse.quote(path)}", ANON,
                token=None if name == "nobody" else users[name]["token"], body={"expiresIn": 60})
    return s == 200 and bool(r and r.get("signedURL"))
def remove_file(name, bucket, path):
    return call("DELETE", f"/storage/v1/object/{bucket}/{urllib.parse.quote(path)}", ANON, token=users[name]["token"])
def listing(bucket, folder):
    s, r = call("POST", f"/storage/v1/object/list/{bucket}", SERVICE, body={"prefix": folder, "limit": 1000})
    if s != 200:
        raise RuntimeError(f"Could not list {bucket} ({s})")
    return r
def file_exists(bucket, path):  # asks for the stored list, not the file, so a cached copy can't mislead
    folder, name = path.rsplit("/", 1)
    return any(x["name"] == name for x in listing(bucket, folder))

def worked(res):   # it was allowed and changed or returned something
    return res[0] in (200, 201) and bool(res[1])
def blocked(res):  # refused outright, or matched nothing
    return res[0] >= 400 or res[1] == []
def refused(res):
    return res[0] >= 400

PNG = bytes.fromhex("89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000002000001000500010d0a2db40000000049454e44ae426082")
SID = {k: str(uuid.uuid4()) for k in ("ben", "ben2", "cat", "out", "ann")}
def scene(text):
    return {"elements": [{"type": "text", "text": text}]}
def start(name, board, tab=None, **kw):
    return rpc(name, "whiteboard_start_editing", p_board=board, p_session=SID[tab or name], **kw)[1] or {}
def save(name, board, version, text, tab=None):
    r = rpc(name, "whiteboard_save", p_board=board, p_session=SID[tab or name], p_version=version, p_scene=scene(text), p_search_text=text)[1] or {}
    if isinstance(r, dict) and r.get("status") == "copy" and r["board_id"] not in boards:
        boards.append(r["board_id"])
    return r
def new_board(name, group=None):
    s, r = rest(name, "POST", "whiteboards", {"name": f"Story {run}", "group_id": group})
    if s == 201:
        boards.append(r[0]["id"])
        return r[0]["id"]
    return None

try:
    # ================================================================ set up: Ann owns a group with Ben and Cat.
    # Zed owns a different group. Out is a signed-in student in neither.
    for n in ("ann", "ben", "cat", "zed", "out"):
        new_user(n)
        s, r = call("POST", "/auth/v1/token?grant_type=password", ANON, body={"email": users[n]["email"], "password": password})
        if s != 200:
            raise RuntimeError(f"Test student could not sign in ({s})")
        users[n]["token"] = r["access_token"]

    s, G = rpc("ann", "agile_create_group", p_name=f"TEST Alpha {run}", p_module="Finance", p_due_on="2027-02-02")
    check("a student can start a project", s == 200 and G, (s, G)); groups.append(G)
    s, H = rpc("zed", "agile_create_group", p_name=f"TEST Zed {run}")
    groups.append(H)
    check("a visitor who isn't signed in can't start a project", refused(rpc("nobody", "agile_create_group", p_name="x")))
    r = rest("ann", "GET", f"agile_members?group_id=eq.{G}")
    check("whoever starts it is its owner", worked(r) and r[1][0]["role"] == "owner", r)

    # ================================================================ invites and joining
    r = rest("ben", "POST", "agile_invites", {"group_id": G})
    check("an outsider can't make an invite", refused(r), r)
    r = rest("ann", "POST", "agile_invites", {"group_id": G})
    check("a member can make an invite", worked(r), r)
    code = r[1][0]["code"]
    check("the invite code is long", len(code) >= 60)
    check("nobody can choose their own code or expiry", refused(rest("ann", "POST", "agile_invites", {"group_id": G, "expires_at": "2040-01-01"})))
    r = rpc("ben", "agile_invite_info", p_code=code)
    check("an invite says who invited you and to what", r[1].get("status") == "ok" and r[1].get("invited_by") == "Ann Test", r)
    check("a made-up code is refused", rpc("ben", "agile_join", p_code="nope")[1].get("status") == "unknown")
    check("a visitor who isn't signed in can't use an invite", refused(rpc("nobody", "agile_join", p_code=code)))
    check("nobody can add themselves without an invite", refused(rest("out", "POST", "agile_members", {"group_id": G, "user_id": uid("out")})))
    for n in ("ben", "cat"):
        r = rpc(n, "agile_join", p_code=code)
        check(f"{n} joins with the invite", r[1].get("status") == "joined", r)
    check("joining twice does nothing", rpc("ben", "agile_join", p_code=code)[1].get("status") == "member")
    check("a member can't make themselves owner", refused(rest("ben", "PATCH", f"agile_members?user_id=eq.{uid('ben')}", {"role": "owner"})))
    check("a member who isn't the owner can't cancel an invite", blocked(rest("ben", "PATCH", f"agile_invites?group_id=eq.{G}", {"cancelled": True})))

    # ================================================================ names
    r = rpc("ben", "agile_people", p_group=G)
    check("members see each other's names", worked(r) and len(r[1]) == 3 and set(r[1][0]) == {"user_id", "full_name"}, r)
    check("an outsider gets no names", blocked(rpc("out", "agile_people", p_group=G)))
    r = rest("ben", "GET", "profiles?select=id")
    check("profiles are still private", worked(r) and [x["id"] for x in r[1]] == [uid("ben")], r)

    # ================================================================ project details
    check("the owner can change project details", worked(rest("ann", "PATCH", f"agile_groups?id=eq.{G}", {"module": "Valuation"})))
    check("a member can't change project details", blocked(rest("ben", "PATCH", f"agile_groups?id=eq.{G}", {"name": "x"})))
    check("a member can't delete the project", blocked(rest("ben", "DELETE", f"agile_groups?id=eq.{G}")))
    r = rest("ben", "POST", "agile_sections", {"group_id": G, "name": "Valuation", "marks": 40})
    check("a member can add a section", worked(r), r); section = r[1][0]["id"]
    check("any member can change it", worked(rest("ben", "PATCH", f"agile_sections?id=eq.{section}", {"marks": 45})))
    check("an outsider can't add or change one", refused(rest("out", "POST", "agile_sections", {"group_id": G, "name": "x"})) and blocked(rest("out", "PATCH", f"agile_sections?id=eq.{section}", {"marks": 1})))
    z_section = rest("zed", "POST", "agile_sections", {"group_id": H, "name": "Z"})[1][0]["id"]

    # ================================================================ tasks
    r = rest("ben", "POST", "agile_tasks", {"group_id": G, "title": "DCF", "section_id": section, "owner_id": uid("ben"), "checker_id": uid("cat")})
    check("a member can add a task", worked(r), r); task = r[1][0]["id"]
    z_task = rest("zed", "POST", "agile_tasks", {"group_id": H, "title": "Z", "owner_id": uid("zed")})[1][0]["id"]
    check("another member can move it", worked(rest("cat", "PATCH", f"agile_tasks?id=eq.{task}", {"col": "doing"})))
    check("another member can't delete it", blocked(rest("cat", "DELETE", f"agile_tasks?id=eq.{task}")))
    check("a task can't use another group's section", refused(rest("ben", "PATCH", f"agile_tasks?id=eq.{task}", {"section_id": z_section})))
    check("a task can't be given to someone outside the group", refused(rest("ben", "PATCH", f"agile_tasks?id=eq.{task}", {"owner_id": uid("zed")})))
    check("a task can't be checked by someone outside the group", refused(rest("ben", "PATCH", f"agile_tasks?id=eq.{task}", {"checker_id": uid("out")})))
    check("a task can't be moved to another group", refused(rest("ben", "PATCH", f"agile_tasks?id=eq.{task}", {"group_id": H})))
    check("nobody can add something under another name", refused(rest("ben", "POST", "agile_tasks", {"group_id": G, "title": "x", "owner_id": uid("ben"), "created_by": uid("ann")})))
    check("a teammate can nudge", rpc("cat", "agile_nudge", p_task=task)[1] == "sent")
    check("only once a day", rpc("cat", "agile_nudge", p_task=task)[1] == "already")
    check("an outsider can't nudge", refused(rpc("out", "agile_nudge", p_task=task)))
    check("others in the group don't see the nudge", blocked(rest("ann", "GET", "agile_nudges")))
    check("the person nudged can mark it seen", worked(rest("ben", "PATCH", f"agile_nudges?task_id=eq.{task}", {"seen": True})))

    # ================================================================ meetings, ideas, notes, links
    meeting = rest("ben", "POST", "agile_meetings", {"group_id": G, "title": "Check-in", "meets_on": "2027-01-13", "meets_at": "14:00"})[1][0]["id"]
    up = "resolution=merge-duplicates," + REP
    check("a member can reply to a meeting", worked(rest("cat", "POST", "agile_meeting_replies", {"group_id": G, "meeting_id": meeting, "user_id": uid("cat"), "reply": "yes"}, up)))
    check("and change their reply", worked(rest("cat", "POST", "agile_meeting_replies", {"group_id": G, "meeting_id": meeting, "user_id": uid("cat"), "reply": "no"}, up)))
    check("nobody can reply for someone else", refused(rest("cat", "POST", "agile_meeting_replies", {"group_id": G, "meeting_id": meeting, "user_id": uid("ben"), "reply": "yes"})))
    check("nobody can change someone else's reply", blocked(rest("ben", "PATCH", f"agile_meeting_replies?meeting_id=eq.{meeting}", {"reply": "yes"})))
    idea = rest("cat", "POST", "agile_ideas", {"group_id": G, "title": "Rental demand"})[1][0]["id"]
    check("a member can like an idea", worked(rest("ben", "POST", "agile_idea_likes", {"group_id": G, "idea_id": idea})))
    check("nobody can like as someone else", refused(rest("ben", "POST", "agile_idea_likes", {"group_id": G, "idea_id": idea, "user_id": uid("ann")})))
    check("nobody can remove someone else's like", blocked(rest("cat", "DELETE", f"agile_idea_likes?idea_id=eq.{idea}")))
    s, made = rpc("ben", "agile_idea_to_task", p_idea=idea)
    check("an idea can become a task", s == 200 and made, (s, made))
    check("only once", rpc("cat", "agile_idea_to_task", p_idea=idea)[1] == made)
    check("an idea can't link to another group's task", refused(rest("cat", "PATCH", f"agile_ideas?id=eq.{idea}", {"task_id": z_task})))
    rest("ben", "DELETE", f"agile_tasks?id=eq.{made}")
    r = rest("ben", "GET", f"agile_ideas?id=eq.{idea}")
    check("deleting the task keeps the idea", worked(r) and r[1][0]["task_id"] is None, r)
    note = rest("ben", "POST", "agile_notes", {"group_id": G, "title": "Storyboard"})[1][0]["id"]
    r = rest("cat", "PATCH", f"agile_notes?id=eq.{note}&version=eq.1", {"title": "Storyboard v2"})
    check("a teammate can edit a note", worked(r) and r[1][0]["version"] == 2 and r[1][0]["updated_by"] == uid("cat"), r)
    check("a save based on an old version doesn't overwrite", blocked(rest("ben", "PATCH", f"agile_notes?id=eq.{note}&version=eq.1", {"title": "x"})))
    check("another member can't delete the note", blocked(rest("cat", "DELETE", f"agile_notes?id=eq.{note}")))
    check("the old column links are shut", refused(rest("ben", "POST", "agile_links", {"group_id": G, "slot": "brief", "url": "https://example.com/brief"})))
    check("only the writer can change an idea", blocked(rest("ben", "PATCH", f"agile_ideas?id=eq.{idea}", {"title": "x"})) and blocked(rest("ann", "PATCH", f"agile_ideas?id=eq.{idea}", {"title": "x"})) and worked(rest("cat", "PATCH", f"agile_ideas?id=eq.{idea}", {"title": "Rental demand now"})))
    check("only whoever added a meeting, or the owner, can change it", blocked(rest("cat", "PATCH", f"agile_meetings?id=eq.{meeting}", {"place": "x"})) and worked(rest("ann", "PATCH", f"agile_meetings?id=eq.{meeting}", {"place": "Library"})))
    rest("ben", "POST", "agile_meeting_replies", {"group_id": G, "meeting_id": meeting, "user_id": uid("ben"), "reply": "yes"}, up)
    replies = lambda m: {x["user_id"] for x in svc("GET", f"agile_meeting_replies?meeting_id=eq.{m}")[1]}
    check("changing the place keeps the replies", replies(meeting) == {uid("ben"), uid("cat")}, replies(meeting))
    r = rest("ben", "PATCH", f"agile_meetings?id=eq.{meeting}", {"meets_at": "15:00"})
    check("changing the time asks everyone else again", worked(r) and r[1][0]["moved_from_at"] == "14:00:00" and r[1][0]["moved_by"] == uid("ben") and replies(meeting) == {uid("ben")}, r)

    # ================================================================ Ask the group: polls
    def poll(name, title="Who do we compare?", choices=("OnTheMarket", "Zoopla", "Auto Trader"), day=None, group=None):
        """Asks a poll. Gives its id and its choices in order."""
        s, p = rpc(name, "agile_save_poll", p_poll=None, p_group=group or G, p_title=title, p_closes_on=day, p_choices=list(choices))
        if s != 200:
            return None, (s, p)
        return p, [c["id"] for c in svc("GET", f"agile_poll_choices?poll_id=eq.{p}&order=position")[1]]
    def see(p):
        return svc("GET", f"agile_polls?id=eq.{p}")[1][0]
    def votes(p):
        return {v["user_id"]: v["choice_id"] for v in svc("GET", f"agile_poll_votes?poll_id=eq.{p}")[1]}
    def vote(name, p, c):
        return rpc(name, "agile_vote", p_poll=p, p_choice=c)
    def act(name, fn, p, **more):
        return rpc(name, fn, p_poll=p, **more)
    def okay(res):
        return res[0] in (200, 204)

    p, c = poll("ben")
    check("a member can ask a poll", p and len(c) == 3, (p, c))
    check("one choice, seven choices or the same one twice are refused",
          not poll("ben", choices=["A"])[0] and not poll("ben", choices="ABCDEFG")[0] and not poll("ben", choices=["Zoopla", " zoopla "])[0])
    check("a day that has gone is refused", not poll("ben", day="2020-01-01")[0])
    check("an outsider can't ask a poll", not poll("out")[0] and not poll("nobody")[0])
    check("nobody can add a poll or a result directly", refused(rest("ben", "POST", "agile_polls", {"group_id": G, "title": "x"})) and refused(rest("ben", "PATCH", f"agile_polls?id=eq.{p}", {"winner_id": c[0]})))
    check("a teammate can't change someone's poll", refused(act("cat", "agile_save_poll", p, p_group=G, p_title="x", p_closes_on=None, p_choices=None)))
    r = vote("cat", p, c[0])
    check("a member can vote", okay(r) and r[1] is False, r)
    vote("cat", p, c[1])
    check("changing your vote moves it, so it's one vote each", votes(p) == {uid("cat"): c[1]}, votes(p))
    mine = {"group_id": G, "poll_id": p, "choice_id": c[0]}
    check("nobody can vote as another person", refused(rest("cat", "POST", "agile_poll_votes", {**mine, "user_id": uid("ben")})) and votes(p) == {uid("cat"): c[1]})
    check("nobody can change or remove someone else's vote", refused(rest("ben", "PATCH", f"agile_poll_votes?poll_id=eq.{p}", {"choice_id": c[0]})) and refused(rest("ben", "DELETE", f"agile_poll_votes?poll_id=eq.{p}")) and votes(p) == {uid("cat"): c[1]})
    check("an outsider can't vote", refused(vote("out", p, c[0])) and refused(vote("zed", p, c[0])) and refused(vote("nobody", p, c[0])))
    q, qc = poll("ben", "Another")
    check("a vote can't be for another poll's choice", refused(vote("ben", p, qc[0])))
    check("the question and choices are fixed once someone has voted", refused(act("ben", "agile_save_poll", p, p_group=G, p_title="New question", p_closes_on=None, p_choices=None)) and refused(act("ben", "agile_save_poll", p, p_group=G, p_title="Who do we compare?", p_closes_on=None, p_choices=["A", "B"])))
    check("only the asker can close it", refused(act("ann", "agile_close_poll", p)) and not see(p)["closed_at"])
    vote("ben", p, c[1])
    r = vote("ann", p, c[0])
    check("the last vote decides it", r[1] is True and see(p)["winner_id"] == c[1], (r, see(p)))
    check("no votes after that", refused(vote("cat", p, c[0])) and refused(vote("cat", p, None)))
    check("only the last voter can undo", refused(act("ben", "agile_undo_vote", p)))
    check("undo takes their vote back and reopens it", okay(act("ann", "agile_undo_vote", p)) and not see(p)["closed_at"] and uid("ann") not in votes(p))
    vote("ann", p, c[1])
    check("an outsider can't make it a task", refused(act("out", "agile_poll_to_task", p)))
    s, made = act("cat", "agile_poll_to_task", p)
    r = svc("GET", f"agile_tasks?id=eq.{made}")
    check("a decided poll can become a task, named after the answer", s == 200 and r[1][0]["title"] == "Who do we compare? Zoopla", (s, made, r))
    check("only once", act("ben", "agile_poll_to_task", p)[1] == made)

    p, c = poll("ben", "A tie")
    vote("ann", p, c[0]); vote("cat", p, c[1])
    check("the asker can close a poll early", okay(act("ben", "agile_close_poll", p)))
    check("a tie has no winner", see(p)["closed_at"] and see(p)["winner_id"] is None)
    check("only the asker breaks it, and only between the tied choices", refused(act("ann", "agile_pick_winner", p, p_choice=c[0])) and refused(act("ben", "agile_pick_winner", p, p_choice=c[2])))
    check("the asker picks the winner", okay(act("ben", "agile_pick_winner", p, p_choice=c[1])) and see(p)["winner_id"] == c[1])
    p, c = poll("ben", "Nobody votes")
    svc("PATCH", f"agile_polls?id=eq.{p}", {"closes_on": "2020-01-01"})
    check("no votes once the day has passed", refused(vote("cat", p, c[0])))
    check("only the asker can open it again", refused(act("cat", "agile_reopen_poll", p)) and okay(act("ben", "agile_reopen_poll", p)) and okay(vote("cat", p, c[0])))

    # Everyone presses at the same moment, several times over.
    odd = []
    with ThreadPoolExecutor(3) as pool:
        for i in range(5):
            p, c = poll("ben", f"Together {i}")
            out = list(pool.map(lambda a: vote(*a), [("ann", p, c[0]), ("ben", p, c[1]), ("cat", p, c[1])]))
            x = see(p)
            if sorted(o[1] is True for o in out) != [False, False, True] or not all(okay(o) for o in out) or len(votes(p)) != 3 or x["winner_id"] != c[1]:
                odd.append((out, x))
    check("three people voting at the same moment gives one right result", not odd, odd)
    check("another member can't delete a poll", blocked(rest("cat", "DELETE", f"agile_polls?id=eq.{p}")))
    check("the project's owner can", worked(rest("ann", "DELETE", f"agile_polls?id=eq.{p}")))

    # ================================================================ Ask the group: ideas with a section, and help
    r = rest("ben", "POST", "agile_ideas", {"group_id": G, "title": "Start with a question", "section_id": section})
    check("an idea can be for a section", worked(r) and r[1][0]["section_id"] == section, r)
    check("but not another group's", refused(rest("cat", "PATCH", f"agile_ideas?id=eq.{idea}", {"section_id": z_section})))
    def ask_help(name, **more):
        return rest(name, "POST", "agile_help_requests", {"group_id": G, "title": "What discount rate?", **more})
    def req(h):
        return svc("GET", f"agile_help_requests?id=eq.{h}")[1][0]
    def helping(name, fn, h, **more):
        return rpc(name, fn, p_help=h, **more)
    r = ask_help("ben", task_id=task, to_user=uid("cat"))
    check("a member can ask someone for help with a task", worked(r), r); help_ = r[1][0]["id"]
    check("an outsider can't ask", refused(ask_help("out")) and refused(ask_help("nobody")))
    check("it can't be about another group's task or person", refused(ask_help("ben", task_id=z_task)) and refused(ask_help("ben", to_user=uid("zed"))))
    check("nobody can ask under another name", refused(ask_help("ben", created_by=uid("ann"))))
    check("only the asker can change it", blocked(rest("cat", "PATCH", f"agile_help_requests?id=eq.{help_}", {"title": "x"})) and worked(rest("ben", "PATCH", f"agile_help_requests?id=eq.{help_}", {"title": "Which rate?"})))
    check("nobody can put a helper on it, or mark it sorted, directly", refused(rest("ben", "PATCH", f"agile_help_requests?id=eq.{help_}", {"helper_id": uid("ann")})) and refused(rest("ben", "PATCH", f"agile_help_requests?id=eq.{help_}", {"sorted_at": "2027-01-01"})))
    helping("ann", "agile_help_seen", help_); a = req(help_)["asked_seen"]
    helping("cat", "agile_help_seen", help_)
    check("only the person asked can dismiss the message", a is False and req(help_)["asked_seen"] is True)
    check("an outsider and the asker can't offer", refused(helping("out", "agile_offer_help", help_)) and refused(helping("ben", "agile_offer_help", help_)))
    with ThreadPoolExecutor(2) as pool:
        out = list(pool.map(lambda n: helping(n, "agile_offer_help", help_), ["ann", "cat"]))
    first = "ann" if okay(out[0]) else "cat"
    check("two people offering at the same moment: one gets it", sorted(okay(o) for o in out) == [False, True] and req(help_)["helper_id"] == uid(first), (out, req(help_)))
    second = "cat" if first == "ann" else "ann"
    check("someone who isn't helping can't mark it sorted", refused(helping(second, "agile_sort_help", help_)) and not req(help_)["sorted_at"])
    check("whoever is helping can", okay(helping(first, "agile_sort_help", help_)) and req(help_)["sorted_by"] == uid(first))
    check("another member can't delete a request", blocked(rest("cat", "DELETE", f"agile_help_requests?id=eq.{help_}")))

    # ================================================================ files
    pdf = f"{G}/{run}/brief.pdf"
    r = upload("ben", "agile-files", pdf)
    check("a member can upload a file", r[0] == 200, r)
    check("a teammate can open it", can_open("cat", "agile-files", pdf))
    check("an outsider can't open it", not can_open("out", "agile-files", pdf))
    check("a visitor who isn't signed in can't open it", not can_open("nobody", "agile-files", pdf))
    check("there is no public address for it", call("GET", f"/storage/v1/object/public/agile-files/{pdf}", ANON)[0] >= 400)
    s, r = call("POST", "/storage/v1/object/list/agile-files", ANON, token=users["out"]["token"], body={"prefix": f"{G}/{run}", "limit": 10})
    check("an outsider can't list the group's files", s >= 400 or r == [], (s, r))
    check("an outsider can't upload into the group", refused(upload("out", "agile-files", f"{G}/{run}/x.pdf")))
    check("a member can't upload into another group", refused(upload("ben", "agile-files", f"{H}/{run}/x.pdf")))
    check("a program is refused", refused(upload("ben", "agile-files", f"{G}/{run}/x.exe", b"MZ", "application/x-msdownload")))
    check("a program pretending to be a PDF is refused", refused(upload("ben", "agile-files", f"{G}/{run}/y.exe", b"MZ")))
    check("a web page is refused", refused(upload("ben", "agile-files", f"{G}/{run}/x.html", b"<script>", "text/html")))
    check("a file over 25 MB is refused", refused(upload("ben", "agile-files", f"{G}/{run}/big.pdf", b"0" * (25 * 1024 * 1024 + 1))))
    f = {"group_id": G, "label": "Brief", "file_name": "brief.pdf", "storage_path": pdf, "size": 13, "mime": "application/pdf"}
    check("a file can't be linked to another group's task", refused(rest("ben", "POST", "agile_files", {**f, "task_id": z_task})))
    check("a file can't point into another group's folder", refused(rest("ben", "POST", "agile_files", {**f, "storage_path": f"{H}/a.pdf"})))
    check("a member can label a file for a task", worked(rest("ben", "POST", "agile_files", {**f, "task_id": task})))
    r = remove_file("cat", "agile-files", pdf)
    check("another member can't delete the file", refused(r) and "content-type" not in str(r) and file_exists("agile-files", pdf), r)
    r = remove_file("ann", "agile-files", pdf)
    check("the owner can delete the file", r[0] == 200 and not file_exists("agile-files", pdf), r)
    upload("ben", "agile-files", pdf)
    r = remove_file("ben", "agile-files", pdf)
    check("whoever uploaded a file can delete it", r[0] == 200 and not file_exists("agile-files", pdf), r)

    # ================================================================ the three Board buttons
    # ---- the brief and Our work
    def add_file(name, **more):
        return rest(name, "POST", "agile_files", {"group_id": G, "label": "x", **more})
    def the(table, i):
        return svc("GET", f"{table}?id=eq.{i}")[1][0]
    r = add_file("ben", label="Assignment brief", kind="brief", url="https://example.com/brief")
    check("a member can add the brief as a link", worked(r), r); brief1 = r[1][0]["id"]
    r = add_file("cat", label="Assignment brief", kind="brief", url="https://example.com/brief2"); brief2 = r[1][0]["id"]
    briefs = svc("GET", f"agile_files?group_id=eq.{G}&kind=eq.brief")[1]
    check("a second brief takes over, and the first stays in Files", [b["id"] for b in briefs] == [brief2] and the("agile_files", brief1)["label"] == "Old assignment brief", briefs)
    with ThreadPoolExecutor(3) as pool:
        out = list(pool.map(lambda n: add_file(n, kind="brief", url=f"https://example.com/{n}"), ["ann", "ben", "cat"]))
    briefs = svc("GET", f"agile_files?group_id=eq.{G}&kind=eq.brief")[1]
    check("three people adding one at the same moment leaves one brief and loses nothing", all(worked(o) for o in out) and len(briefs) == 1 and len(svc("GET", f"agile_files?group_id=eq.{G}&url=not.is.null")[1]) == 5, (out, briefs))
    check("a link can't hold code", refused(add_file("ben", kind="work", url="javascript:alert(1)")) and refused(add_file("ben", kind="work", url="ftp://example.com")))
    check("it has to be a file or a link", refused(add_file("ben", kind="work")) and refused(add_file("ben", url="https://example.com", storage_path=f"{G}/x.pdf", file_name="x.pdf")))
    check("an outsider can't add one", refused(add_file("out", kind="brief", url="https://example.com")) and refused(add_file("nobody", kind="work", url="https://example.com")))
    work = add_file("ben", kind="work", url="https://example.com/slides")[1][0]["id"]
    check("any member can mark the final version", worked(rest("cat", "PATCH", f"agile_files?id=eq.{work}", {"final": True})))
    check("an outsider can't", blocked(rest("out", "PATCH", f"agile_files?id=eq.{work}", {"final": False})) and the("agile_files", work)["final"] is True)
    check("nobody can turn a file into the brief afterwards", refused(rest("ben", "PATCH", f"agile_files?id=eq.{work}", {"kind": "brief"})))

    # ---- sections and marks
    names = lambda: [x["name"] for x in svc("GET", f"agile_sections?group_id=eq.{G}&order=position")[1]]
    s, new = rpc("cat", "agile_save_sections", p_group=G, p_sections=[{"id": section, "name": "Valuation", "marks": 40}, {"name": "Slides", "marks": 10}, {"name": "Research", "marks": None}], p_moves={})
    check("any member can save the sections", s == 200 and len(new) == 2 and names() == ["Valuation", "Slides", "Research"], (s, new))
    slides, research = new
    on = lambda name, sec, who, g=None: rest(name, "POST", "agile_section_people", {"group_id": g or G, "section_id": sec, "user_id": uid(who)})
    check("any member can put someone on a section", worked(on("ben", slides, "cat")))
    check("not someone outside the group, and an outsider can't", refused(on("ben", slides, "zed")) and refused(on("out", slides, "ben")) and refused(on("ben", z_section, "ben")))
    moving = rest("ben", "POST", "agile_tasks", {"group_id": G, "title": "Make the slides", "section_id": slides})[1][0]["id"]
    rpc("ben", "agile_save_sections", p_group=G, p_sections=[{"id": section, "name": "Valuation", "marks": 40}], p_moves={slides: section})
    check("removing a section moves its tasks, and leaves sections it wasn't told about", names() == ["Valuation", "Research"] and the("agile_tasks", moving)["section_id"] == section, names())
    s, r = rpc("ben", "agile_restore_sections", p_group=G, p_sections=[{"id": section, "name": "Valuation", "marks": 40}, {"id": slides, "name": "Slides", "marks": 10, "everyone": None, "people": [uid("cat"), uid("zed")]}], p_tasks={moving: slides}, p_added=[])
    who = [x["user_id"] for x in svc("GET", f"agile_section_people?section_id=eq.{slides}")[1]]
    check("undo brings back the section, its people and its tasks", s in (200, 204) and "Slides" in names() and the("agile_tasks", moving)["section_id"] == slides and who == [uid("cat")], (s, r, who))
    check("an outsider can't save or undo", refused(rpc("out", "agile_save_sections", p_group=G, p_sections=[], p_moves={section: None})) and refused(rpc("zed", "agile_restore_sections", p_group=G, p_sections=[], p_tasks={}, p_added=[section])))
    rpc("zed", "agile_save_sections", p_group=H, p_sections=[{"id": section, "name": "Stolen"}], p_moves={section: None})
    check("or reach into this group from their own", "Valuation" in names(), names())

    # ---- who marked a task done
    rest("ben", "PATCH", f"agile_tasks?id=eq.{moving}", {"col": "done"})
    check("a finished task says who marked it done", the("agile_tasks", moving)["done_by"] == uid("ben") and the("agile_tasks", moving)["done_on"])
    rest("cat", "PATCH", f"agile_tasks?id=eq.{moving}", {"col": "doing"}); a = the("agile_tasks", moving)["done_by"]
    rest("cat", "PATCH", f"agile_tasks?id=eq.{moving}", {"col": "done"})
    check("taking it out clears that, and undoing it brings the name back", a is None and the("agile_tasks", moving)["done_by"] == uid("ben"))
    check("nobody can set the name themselves", refused(rest("ben", "PATCH", f"agile_tasks?id=eq.{moving}", {"done_by": uid("cat")})))

    # ---- the hand-in checklist
    handin = lambda: svc("GET", f"agile_handin?group_id=eq.{G}")[1][0]
    ticks = lambda: {x["item"]: x["user_id"] for x in svc("GET", f"agile_checks?group_id=eq.{G}")[1]}
    quiet = "resolution=ignore-duplicates," + REP
    tick = lambda name, item, **more: rest(name, "POST", "agile_checks?on_conflict=group_id,item", {"group_id": G, "item": item, **more}, quiet)
    check("it can't be handed in before saying what it is", refused(rpc("ben", "agile_hand_in", p_group=G, p_on=True)))
    check("a member can say what they're handing in", okay(rpc("ben", "agile_save_kinds", p_group=G, p_kinds=["slides", "video"])) and handin()["kinds"] == ["slides", "video"])
    check("only things we know, and not an outsider", refused(rpc("ben", "agile_save_kinds", p_group=G, p_kinds=["poem"])) and refused(rpc("out", "agile_save_kinds", p_group=G, p_kinds=["report"])))
    check("a member can tick a line", worked(tick("ben", "slides-sources")) and ticks() == {"slides-sources": uid("ben")}, ticks())
    check("nobody can tick as another person", refused(tick("ben", "slides-spelling", user_id=uid("cat"))) and refused(rest("cat", "PATCH", f"agile_checks?group_id=eq.{G}", {"user_id": uid("cat")})))
    check("an outsider can't tick or untick", refused(tick("out", "slides-spelling")) and refused(tick("nobody", "slides-spelling")) and blocked(rest("out", "DELETE", f"agile_checks?group_id=eq.{G}")) and len(ticks()) == 1)
    check("made-up lines are refused", refused(tick("ben", "hello")) and refused(tick("ben", str(uuid.uuid4()))))
    odd = []
    with ThreadPoolExecutor(3) as pool:
        for i in range(5):
            svc("DELETE", f"agile_checks?group_id=eq.{G}&item=eq.video-sound")
            out = list(pool.map(lambda n: tick(n, "video-sound"), ["ann", "ben", "cat"]))
            rows = svc("GET", f"agile_checks?group_id=eq.{G}&item=eq.video-sound")[1]
            if any(o[0] >= 400 for o in out) or len(rows) != 1:
                odd.append((out, rows))
    check("three people ticking at the same moment leaves one tick", not odd, odd)
    r = rest("ben", "POST", "agile_check_items", {"group_id": G, "text": "15 minutes at most"})
    check("a member can add a line", worked(r), r); line = r[1][0]["id"]
    z_line = rest("zed", "POST", "agile_check_items", {"group_id": H, "text": "Z"})[1][0]["id"]
    check("and tick it, but not another group's", worked(tick("cat", line)) and refused(tick("cat", z_line)))
    check("only whoever added it, or the owner, can change it", blocked(rest("cat", "PATCH", f"agile_check_items?id=eq.{line}", {"text": "x"})) and blocked(rest("cat", "DELETE", f"agile_check_items?id=eq.{line}")) and worked(rest("ann", "PATCH", f"agile_check_items?id=eq.{line}", {"text": "15 minutes"})))
    check("nobody can add a line under another name", refused(rest("ben", "POST", "agile_check_items", {"group_id": G, "text": "x", "created_by": uid("cat")})))
    rest("ben", "DELETE", f"agile_check_items?id=eq.{line}")
    check("deleting a line takes its tick with it", line not in ticks())
    check("anyone in the group can untick", worked(rest("cat", "DELETE", f"agile_checks?group_id=eq.{G}&item=eq.slides-sources")))
    rest("ben", "POST", "agile_check_items", {"group_id": G, "text": "Harvard references"})
    tick("ann", "slides-practised")
    with ThreadPoolExecutor(2) as pool:
        list(pool.map(lambda n: rpc(n, "agile_hand_in", p_group=G, p_on=True), ["ann", "ann"]))
    h1 = handin(); rpc("cat", "agile_hand_in", p_group=G, p_on=True)
    check("handing it in says who and when, and the first one counts", h1["handed_by"] == uid("ann") and h1["handed_at"] and handin() == h1, (h1, handin()))
    check("nobody can write that themselves", refused(rest("ben", "PATCH", f"agile_handin?group_id=eq.{G}", {"handed_by": uid("ben")})) and refused(rpc("out", "agile_hand_in", p_group=G, p_on=False)))
    rpc("cat", "agile_hand_in", p_group=G, p_on=False)
    check("a member can say it isn't handed in yet", handin()["handed_at"] is None and handin()["handed_by"] is None)
    rpc("ann", "agile_hand_in", p_group=G, p_on=True)

    # ---- finding a time
    SLOTS = [{"date": "2099-01-27", "time": "10:30"}, {"date": "2099-01-26", "time": "17:00"}, {"date": "2099-01-28", "time": "12:00"}]
    def times(name, title="Rehearsal", slots=SLOTS):
        s, p = rpc(name, "agile_save_poll", p_poll=None, p_group=G, p_title=title, p_closes_on=None, p_choices=None, p_slots=slots)
        return (p, svc("GET", f"agile_poll_choices?poll_id=eq.{p}&order=position")[1]) if s == 200 else (None, (s, p))
    can = lambda name, p, c, on=True: rpc(name, "agile_tick_time", p_poll=p, p_choice=c, p_on=on)
    p, c = times("ben")
    check("a member can ask for a time, in date order", p and [x["meets_at"] for x in c] == ["17:00:00", "10:30:00", "12:00:00"], (p, c))
    check("one time, the same time twice or a day that has gone is refused", not times("ben", slots=SLOTS[:1])[0] and not times("ben", slots=[SLOTS[0], SLOTS[0]])[0] and not times("ben", slots=[SLOTS[0], {"date": "2020-01-01", "time": "10:00"}])[0])
    for n in ("ann", "ben", "cat"):
        can(n, p, c[0]["id"])
    can("ann", p, c[1]["id"]); can("ann", p, c[1]["id"])
    got = svc("GET", f"agile_poll_ticks?poll_id=eq.{p}")[1]
    check("everyone can tick more than one, and it doesn't close by itself", len(got) == 4 and not see(p)["closed_at"], got)
    check("nobody can tick for someone else, or from outside", refused(rest("ben", "POST", "agile_poll_ticks", {"group_id": G, "poll_id": p, "choice_id": c[2]["id"], "user_id": uid("cat")})) and refused(can("out", p, c[0]["id"])) and refused(can("nobody", p, c[0]["id"])))
    check("an ordinary vote can't go on it", refused(vote("cat", p, c[0]["id"])))
    check("no meeting until it's decided", refused(act("ann", "agile_poll_to_meeting", p)))
    act("ben", "agile_close_poll", p)
    with ThreadPoolExecutor(2) as pool:
        out = list(pool.map(lambda n: act(n, "agile_poll_to_meeting", p), ["ann", "cat"]))
    made_m = out[0][1]
    check("two people making it a meeting get the same one", okay(out[0]) and out[0][1] == out[1][1] and the("agile_meetings", made_m)["meets_at"] == "17:00:00", out)
    check("everyone who ticked that time is going", replies(made_m) == {uid("ann"), uid("ben"), uid("cat")})
    check("it can't be reopened after that", refused(act("ben", "agile_reopen_poll", p)))
    svc("DELETE", f"agile_meetings?id=eq.{made_m}")
    check("deleting the meeting keeps the poll", see(p)["meeting_id"] is None)

    # ================================================================ whiteboards: who can open them
    mine, shared, foreign = new_board("ben"), new_board("ben", G), new_board("zed", H)
    check("a student can make personal and group boards", mine and shared and foreign, (mine, shared, foreign))
    check("nobody can make a board in a group they're not in", new_board("ben", H) is None)
    check("a personal board is private, even from the group's owner", blocked(rest("ann", "GET", f"whiteboards?id=eq.{mine}")))
    check("every member can open a group board", worked(rest("cat", "GET", f"whiteboards?id=eq.{shared}")))
    check("an outsider with the exact address sees nothing", blocked(rest("out", "GET", f"whiteboards?id=eq.{shared}")) and start("out", shared).get("status") == "unknown")
    check("a member can rename a group board", worked(rest("cat", "PATCH", f"whiteboards?id=eq.{shared}", {"name": f"Storyboard {run}"})))
    check("a drawing can't be changed without the editing rules", refused(rest("ben", "PATCH", f"whiteboards?id=eq.{shared}", {"scene": {}})))
    check("a board can't be moved into a group its owner isn't in", refused(rpc("ben", "whiteboard_move_to_group", p_board=mine, p_group=H)))
    check("nobody else can move your board", refused(rpc("ann", "whiteboard_move_to_group", p_board=mine, p_group=G)))

    # ---- one person at a time
    check("Ben starts editing", start("ben", shared).get("status") == "editing")
    r = start("cat", shared)
    check("Cat can look, and sees who is editing", r.get("status") == "watching" and r.get("editor_name") == "Ben Test", r)
    check("Cat can't force her way in", start("cat", shared, p_take_over=True).get("status") == "watching")
    r = start("ben", shared, "ben2")
    check("Ben's second tab is told it's already open", r.get("status") == "watching" and r.get("you") is True, r)
    r = save("ben", shared, 1, "first")
    check("Ben's save goes in", r.get("status") == "saved" and r.get("version") == 2, r)
    check("the same save sent twice is safe", save("ben", shared, 1, "first").get("status") == "saved")
    r = save("cat", shared, 3, "cat too early")
    check("a save by someone who isn't editing becomes a copy", r.get("status") == "copy" and r.get("board_id") != shared, r)
    svc("PATCH", f"whiteboards?id=eq.{shared}", {"editor_seen_at": "2020-01-01T00:00:00Z"})
    check("Cat can take over once Ben is inactive", start("cat", shared).get("status") == "editing")
    check("Ben is told he's no longer editing", rpc("ben", "whiteboard_still_editing", p_board=shared, p_session=SID["ben"])[1] is False)
    check("Cat's save goes in", save("cat", shared, 3, "cats drawing").get("status") == "saved")
    r = save("ben", shared, 3, "bens late drawing")
    late = r.get("board_id")
    check("Ben's late save is kept as his own named copy", r.get("status") == "copy" and r.get("name", "").endswith("(Ben’s copy)"), r)
    check("sending it again doesn't make a second copy", save("ben", shared, 3, "bens late drawing").get("board_id") == late)
    r = svc("GET", f"whiteboards?id=eq.{shared}&select=search_text")
    check("Cat's work was not overwritten", r[1][0]["search_text"] == "cats drawing", r)
    rpc("cat", "whiteboard_stop_editing", p_board=shared, p_session=SID["cat"])
    check("the board is free as soon as Cat closes it", start("ann", shared).get("status") == "editing")
    r = save("out", shared, 1, "outsider")
    s2 = svc("GET", f"whiteboards?id=eq.{r.get('board_id')}&select=group_id,name")
    check("an outsider's save never touches the board or its group", r.get("board_id") != shared and s2[1][0]["group_id"] is None and "Story" not in s2[1][0]["name"], (r, s2))

    # ---- boards in notes
    def show(name, board):
        return rest(name, "PATCH", f"agile_notes?id=eq.{note}", {"content": {"type": "doc", "content": [{"type": "whiteboard", "attrs": {"board": board}}]}})
    check("a note can show a board from its group", worked(show("cat", shared)))
    r = rest("ann", "GET", f"agile_note_boards?board_id=eq.{shared}")
    check("the board knows it is used in a note", worked(r) and r[1][0]["note_id"] == note, r)
    check("a note can't show another group's board", refused(show("cat", foreign)))
    check("a note can't show a personal board", refused(show("ben", mine)))

    # ---- pictures on boards
    pic, secret = f"{shared}/pic1", f"{mine}/pic1"
    check("a member can add a picture to a board", upload("cat", "whiteboard-files", pic, PNG, "image/png")[0] == 200)
    upload("ben", "whiteboard-files", secret, PNG, "image/png")
    check("teammates can see it", can_open("ann", "whiteboard-files", pic))
    check("an outsider can't", not can_open("out", "whiteboard-files", pic))
    check("pictures on a personal board are private", file_exists("whiteboard-files", secret) and not can_open("ann", "whiteboard-files", secret))
    check("an outsider can't add a picture", refused(upload("out", "whiteboard-files", f"{shared}/pic2", PNG, "image/png")))
    check("a picture over 4 MB is refused", refused(upload("cat", "whiteboard-files", f"{shared}/big", b"0" * (4 * 1024 * 1024 + 1), "image/png")))
    check("an SVG is refused", refused(upload("cat", "whiteboard-files", f"{shared}/svg", b"<svg/>", "image/svg+xml")))
    check("a member who didn't make it can't delete the board", blocked(rest("cat", "DELETE", f"whiteboards?id=eq.{shared}")))
    check("the group's owner can delete it", worked(rest("ann", "DELETE", f"whiteboards?id=eq.{late}")))

    # ================================================================ outsiders and visitors, every table
    tables = ["agile_groups", "agile_members", "agile_invites", "agile_sections", "agile_tasks", "agile_links", "agile_nudges", "agile_meetings",
              "agile_meeting_replies", "agile_ideas", "agile_idea_likes", "agile_notes", "agile_files", "agile_note_boards", "agile_polls", "agile_poll_choices", "agile_poll_votes", "agile_help_requests",
              "agile_section_people", "agile_handin", "agile_check_items", "agile_checks", "agile_poll_ticks"]
    empty_now = {"agile_links"}  # moved into Files by 008
    for t in tables:
        full = svc("GET", f"{t}?group_id=eq.{G}" if t != "agile_groups" else f"{t}?id=eq.{G}")
        flt = t + (f"?id=eq.{G}" if t == "agile_groups" else f"?group_id=eq.{G}")
        out, nob = rest("out", "GET", flt), rest("nobody", "GET", flt)
        check(f"outsider and visitor get nothing from {t}", (worked(full) or t in empty_now) and blocked(out) and refused(nob), (full[0], out, nob))
    check("a visitor gets nothing from whiteboards", refused(rest("nobody", "GET", "whiteboards")))
    check("an outsider can't change a task", blocked(rest("out", "PATCH", f"agile_tasks?id=eq.{task}", {"title": "x"})))
    check("an outsider can't add a note", refused(rest("out", "POST", "agile_notes", {"group_id": G, "title": "x"})))

    # ================================================================ the limit of 10, expired and cancelled invites
    code = rest("cat", "POST", "agile_invites", {"group_id": G})[1][0]["code"]
    for i in range(7):
        new_user(f"extra{i}")
        svc("POST", "agile_members", {"group_id": G, "user_id": uid(f"extra{i}")})
    r = rpc("out", "agile_join", p_code=code)
    check("an 11th person can't join", r[1].get("status") == "full", r)
    svc("DELETE", f"agile_members?group_id=eq.{G}&user_id=eq.{uid('extra6')}")
    svc("PATCH", f"agile_invites?code=eq.{code}", {"expires_at": "2020-01-01T00:00:00Z"})
    r = rpc("out", "agile_join", p_code=code)
    check("an expired invite is refused", r[1].get("status") == "expired", r)
    code = rest("ann", "POST", "agile_invites", {"group_id": G})[1][0]["code"]
    check("the owner can cancel an invite", worked(rest("ann", "PATCH", f"agile_invites?code=eq.{code}", {"cancelled": True})))
    r = rpc("out", "agile_join", p_code=code)
    check("a cancelled invite is refused", r[1].get("status") == "cancelled", r)

    # ================================================================ leaving
    everyone = [m["user_id"] for m in svc("GET", f"agile_members?group_id=eq.{G}")[1]]
    p, c = poll("ann", "Only Ben is missing")
    svc("POST", "agile_poll_votes", [{"group_id": G, "poll_id": p, "choice_id": c[0], "user_id": u} for u in everyone if u != uid("ben")])
    open_poll, oc = poll("ann", "Still open"); vote("ben", open_poll, oc[0]); vote("cat", open_poll, oc[1])
    ben_help = ask_help("ann", to_user=uid("ben"))[1][0]["id"]
    wait, wc = times("ann", "Everyone but Ben")
    svc("POST", "agile_poll_ticks", [{"group_id": G, "poll_id": wait, "choice_id": wc[0]["id"], "user_id": u} for u in everyone])
    on("ann", slides, "ben"); tick("ben", "video-link")
    code = rest("ann", "POST", "agile_invites", {"group_id": G})[1][0]["code"]
    check("a member can't remove someone", blocked(rest("cat", "DELETE", f"agile_members?group_id=eq.{G}&user_id=eq.{uid('ben')}")))
    check("the owner can remove someone", worked(rest("ann", "DELETE", f"agile_members?group_id=eq.{G}&user_id=eq.{uid('ben')}")))
    check("they lose the project and its boards at once, even ones they made",
          blocked(rest("ben", "GET", f"agile_tasks?group_id=eq.{G}")) and blocked(rest("ben", "GET", f"whiteboards?id=eq.{shared}")) and not can_open("ben", "whiteboard-files", pic))
    r = rest("ann", "GET", f"agile_tasks?id=eq.{task}")
    check("their work stays, without their name on it", worked(r) and r[1][0]["owner_id"] is None, r)
    check("their vote goes, and the poll stays open", votes(open_poll) == {uid("cat"): oc[1]} and not see(open_poll)["closed_at"])
    check("a poll that was only waiting for them is decided", see(p)["winner_id"] == c[0], see(p))
    check("finding a time stays open, without their ticks", not see(wait)["closed_at"] and uid("ben") not in {x["user_id"] for x in svc("GET", f"agile_poll_ticks?poll_id=eq.{wait}")[1]})
    check("they come off their section, and what they ticked stays ticked", uid("ben") not in {x["user_id"] for x in svc("GET", f"agile_section_people?group_id=eq.{G}")[1]} and ticks().get("video-link") == uid("ben"), ticks())
    check("a request to them becomes a request to everyone", req(ben_help)["to_user"] is None)
    check("they can't vote any more", refused(vote("ben", open_poll, oc[0])))
    check("the old invite link won't let them back in", rpc("ben", "agile_join", p_code=code)[1].get("status") == "cancelled")
    r = save("ben", shared, 1, "after leaving")
    s2 = svc("GET", f"whiteboards?id=eq.{r.get('board_id')}&select=group_id,owner_id")
    check("a late drawing after leaving goes to their own boards", s2[1] and s2[1][0] == {"group_id": None, "owner_id": uid("ben")}, (r, s2))

    # ================================================================ deleting an account
    ann_own, ann_group = new_board("ann"), new_board("ann", G)
    s, r = call("DELETE", f"/auth/v1/admin/users/{uid('ann')}", SERVICE)
    check("an account can be deleted", s == 200, (s, r))
    if s == 200:
        users.pop("ann")
        r = svc("GET", f"agile_groups?id=eq.{G}")
        check("the project stays", worked(r) and r[1][0]["created_by"] is None, r)
        r = svc("GET", f"agile_members?group_id=eq.{G}&role=eq.owner")
        check("the longest-standing member becomes the owner", worked(r) and r[1][0]["user_id"] == uid("cat"), r)
        check("what they asked stays, without their name", see(open_poll)["created_by"] is None and req(ben_help)["created_by"] is None)
        check("their ticks stay, without their name", ticks().get("slides-practised", "gone") is None, ticks())
        check("it's still handed in", handin()["handed_at"] and handin()["handed_by"] is None, handin())
        check("the new owner can close their poll", okay(act("cat", "agile_close_poll", open_poll)) and see(open_poll)["winner_id"] == oc[1])
        check("their personal board goes", blocked(svc("GET", f"whiteboards?id=eq.{ann_own}")))
        check("their group board stays", worked(svc("GET", f"whiteboards?id=eq.{ann_group}")))
    check("the new owner can delete the project", worked(rest("cat", "DELETE", f"agile_groups?id=eq.{G}")))
    check("its boards go with it", blocked(svc("GET", f"whiteboards?group_id=eq.{G}")))

except Exception as e:
    check("the test ran to the end", False, repr(e))
finally:
    # ================================================================ clean up everything the script made
    print("\nCleaning up…")
    def empty(bucket, folder):
        for it in listing(bucket, folder):
            path = folder + "/" + it["name"]
            if it.get("id"):
                call("DELETE", f"/storage/v1/object/{bucket}/{urllib.parse.quote(path)}", SERVICE)
            else:
                empty(bucket, path)
        return listing(bucket, folder) == []
    clean = True
    for bucket, folders in (("agile-files", groups), ("whiteboard-files", boards)):
        for folder in folders:
            try:
                clean = (not folder or empty(bucket, folder)) and clean
            except Exception as e:
                print("Could not empty a folder:", e); clean = False
    for g in groups:
        if g: svc("DELETE", f"agile_groups?id=eq.{g}")
    for b in boards:
        if b: svc("DELETE", f"whiteboards?id=eq.{b}")
    for u in users.values():
        clean = call("DELETE", f"/auth/v1/admin/users/{u['id']}", SERVICE)[0] == 200 and clean
    left = [x for g in groups if g for x in (svc("GET", f"agile_groups?id=eq.{g}")[1] or [])] + [x for b in boards if b for x in (svc("GET", f"whiteboards?id=eq.{b}&select=id")[1] or [])]
    check("everything the test made was removed", clean and not left, (clean, left))

print(f"\n{sum(results)}/{len(results)} checks passed")
sys.exit(0 if results and all(results) else 1)
