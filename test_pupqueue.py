import base64, csv, hashlib, http.client, io, json, re, tempfile, threading, urllib.error, urllib.parse, urllib.request, uuid
from pathlib import Path
import pupqueue as pq

CANON = re.compile(r"(?:(\d+)d)?(?:(\d+)h)?(?:(\d+)min)?")

def test_duration():
    # every minute count: formatted form is canonical (h < 24, min < 60, no zero parts) and parses back
    for m in range(30000):
        s = pq.format_duration(m)
        d, h, n = (int(x or 0) for x in CANON.fullmatch(s).groups()) if m else (0, 0, 0)
        assert h < 24 and n < 60 and d * 1440 + h * 60 + n == m, (m, s)
        assert pq.parse_duration(s) == pq.parse_duration(str(m)) == pq.parse_duration(f"{m}min") == m, (m, s)
    # any mix of units gives the same total, and in any spelling
    for d in range(4):
        for h in range(0, 49, 5):
            for n in range(0, 200, 13):
                total = d * 1440 + h * 60 + n
                for spelling in (f"{d}d{h}h{n}min", f"{d} days {h} hours {n} minutes", f"{d}天{h}小时{n}分钟"):
                    assert pq.parse_duration(spelling) == total, spelling
                assert pq.format_duration(pq.parse_duration(f"{d}d{h}h{n}")) == pq.format_duration(total)  # last unit omitted = min
    for h in range(300):  # whole hours and days convert up
        assert pq.parse_duration(f"{h}h") == h * 60 and pq.parse_duration(f"{h}d") == h * 1440
    assert pq.parse_duration("1.5h") == 90 and pq.parse_duration("0.25d") == 360 and pq.parse_duration("") == ""
    assert [pq.parse_duration(x) for x in ("0.4", "0.5", "1.5", "2.5")] == [0, 1, 2, 3]  # halves round up, every time
    for s, m in (("1min30", 1), ("1min20", 1), ("1m30", 1), ("1分30", 1), ("2h1min30", 121), ("1h30", 90), ("1d2", 1442)):
        assert pq.parse_duration(s) == m, s  # a number after minutes would be seconds: left out
    for bad in ("abc", "5x", "h", "-5", "1.5.5", "1 h 2 x", "min5", "9" * 400):
        try: pq.parse_duration(bad); assert False, bad
        except ValueError: pass

def test_email():
    for ok in ("a@b.co", "first.last+tag@mail.example.com", "x_y@sub-domain.org"):
        assert pq.EMAIL_RE.fullmatch(ok), ok
    for bad in ("abc", "a@b", "a@@b.com", "a b@c.com", "@b.com", "a@b.", "a..b@c.com", ".a@c.com", "a@-b.com"):
        assert not pq.EMAIL_RE.fullmatch(bad), bad

def test_storage_and_api():
    tmp = Path(tempfile.mkdtemp())
    pq.RECORDS, pq.PHOTOS, pq.SETTINGS_FILE = tmp / "task_records", tmp / "task_records" / "photos", tmp / "s.json"
    srv = pq.ThreadingHTTPServer(("127.0.0.1", 0), pq.Handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{srv.server_port}"
    def call(m, u, b=None, h={}):
        data = b if isinstance(b, bytes) else json.dumps(b).encode() if b is not None else None
        try: return json.load(urllib.request.urlopen(urllib.request.Request(base + u, data, h, method=m)))
        except urllib.error.HTTPError as e: return {"status": e.code, **json.load(e)}
    a = call("POST", "/api/tasks", {"title": "Cmsn", "type": "Commission", "priority": "Low", "estimate": "70min", "price": "50", "currency": "cny"})
    b = call("POST", "/api/tasks", {"title": "Gift", "type": "Gift", "client_socials": [{"net": "QQ", "handle": "1"}]})
    assert a["status"] == "Waitlist" and b["status"] == "Ready" and a["estimate"] == "1h10min" and a["currency"] == "CNY"
    call("POST", "/api/tasks", {"id": a["id"], "status": "Completed"})
    assert "Cmsn" in (pq.RECORDS / "completed.csv").read_text("utf-8-sig")
    assert "Cmsn" not in (pq.RECORDS / "active.csv").read_text("utf-8-sig")
    assert call("POST", "/api/tasks", {"title": ""})["error"] == "title_required"
    assert call("POST", "/api/tasks", {"title": "x", "price": "abc"})["status"] == 400
    assert call("POST", "/api/tasks", {"title": "x", "price": "-1"})["status"] == 400
    assert call("POST", "/api/tasks", {"title": "x", "estimate": "5x"})["error"] == "invalid_estimate"
    assert call("POST", "/api/tasks", {"title": "x", "client_email": "nope@x"})["error"] == "invalid_email"
    ok = call("POST", "/api/tasks", {"id": b["id"], "client_email": " me@example.com "})
    assert ok["client_email"] == "me@example.com"
    ok = call("POST", "/api/tasks", {"id": b["id"], "client_email": None, "notes": None, "estimate": None})  # JSON null clears, never stores "None"
    assert ok["client_email"] == ok["notes"] == ok["estimate"] == "" and ok["title"] == "Gift"
    c = http.client.HTTPConnection("127.0.0.1", srv.server_port, timeout=5)  # a negative length must not hang the server
    c.putrequest("POST", "/api/tasks"); c.putheader("Content-Length", "-1"); c.endheaders()
    assert c.getresponse().status == 400
    # photos land in task_records/photos, even for a Chinese filename (sent percent-encoded)
    p = call("POST", "/api/upload", b"img", {"X-Filename": "%E5%9B%BE%E7%89%87.PNG"})["path"]
    assert p.startswith("task_records/photos/") and (pq.RECORDS.parent / p).read_bytes() == b"img"
    # any format by default, but a page that could run scripts on PupQueue's address is only offered as a download
    h = call("POST", "/api/upload", b"<script>", {"X-Filename": "evil.html"})["path"]
    with urllib.request.urlopen(base + "/" + h.removeprefix("task_records/")) as r:
        assert r.headers["Content-Type"] == "application/octet-stream" and r.headers["X-Content-Type-Options"] == "nosniff"
    pdf = call("POST", "/api/upload", b"%PDF", {"X-Filename": "ref.pdf"})["path"]
    with urllib.request.urlopen(base + "/" + pdf.removeprefix("task_records/")) as r:
        assert r.headers["Content-Type"] == "application/pdf"
    # a file opens in the computer's own app; never a program, nor anything outside the photos folder
    opened, real_open = [], pq.open_file
    pq.open_file = opened.append
    try:
        assert call("POST", "/api/photos/open", {"path": pdf}) == {"ok": True} and opened == [(pq.RECORDS.parent / pdf).resolve()]
        bat = call("POST", "/api/upload", b"x", {"X-Filename": "a.BAT"})["path"]
        assert call("POST", "/api/photos/open", {"path": bat})["error"] == "runnable_file"
        pyw = call("POST", "/api/upload", b"x", {"X-Filename": "ref.pyw"})["path"]  # runs silently wherever Python is installed
        assert call("POST", "/api/photos/open", {"path": pyw})["error"] == "runnable_file"
        iso = call("POST", "/api/upload", b"x", {"X-Filename": "brief.iso"})["path"]  # opening mounts it, and its files can run
        assert call("POST", "/api/photos/open", {"path": iso})["error"] == "runnable_file"
        assert call("POST", "/api/photos/open", {"path": "task_records/active.csv"})["error"] == "not_found"
        assert call("POST", "/api/photos/open", {"path": "task_records/photos/../../pupqueue.py"})["error"] == "not_found"
        assert call("POST", "/api/photos/open", [pdf])["status"] == 400 and len(opened) == 1
    finally:
        pq.open_file = real_open
    # a list of formats in Settings limits uploads to those (written any way: ".PDF" counts as "pdf")
    assert call("POST", "/api/settings", {"upload_formats": [".PNG", " pdf", "png"]})["upload_formats"] == ["png", "pdf"]
    assert call("POST", "/api/upload", b"x", {"X-Filename": "a.txt"})["error"] == "unsupported_format"
    assert call("POST", "/api/upload", b"x", {"X-Filename": "noext"})["error"] == "unsupported_format"
    assert call("POST", "/api/settings", {"upload_formats": ["../x"]})["error"] == "invalid_formats"
    call("POST", "/api/settings", {"upload_formats": []})
    with urllib.request.urlopen(base + "/" + p.removeprefix("task_records/")) as r:
        assert r.read() == b"img" and r.headers["Content-Type"] == "image/png"
    # every page has its own address and loads its own script; files outside the fixed list are not served
    for page in ("queue", "board", "projects", "calendar", "insights", "settings"):
        with urllib.request.urlopen(f"{base}/{page}") as r:
            assert f'data-view="{page}"' in r.read().decode() and r.headers["Content-Type"] == "text/html; charset=utf-8"
    with urllib.request.urlopen(base + "/js/board.js") as r:
        assert r.headers["Content-Type"] == "text/javascript; charset=utf-8"
    for bad in ("/js/../../pupqueue.py", "/js/x.js", "/index.html", "/static/js/common.js", "/settings.json"):
        assert call("GET", bad)["status"] == 404, bad
    state = call("GET", "/api/state")
    assert len(state["tasks"]) == 2 and "en" in state["languages"] and state["version"] == pq.VERSION
    assert state["settings"]["default_due_time"] == "00:00" and state["settings"]["currency"] == ""
    assert call("POST", "/api/settings", {"default_due_time": "25:00"})["error"] == "invalid_time"
    assert call("POST", "/api/settings", {"currency": "euro"})["error"] == "invalid_currency"
    assert state["settings"]["theme"] == "auto" and call("POST", "/api/settings", {"theme": "neon"})["error"] == "invalid_theme"
    assert call("POST", "/api/settings", {"theme": "dark"})["theme"] == "dark"
    assert call("POST", "/api/settings", {"currency": "EUR", "default_due_time": "18:00"})["currency"] == "EUR"
    call("DELETE", f"/api/tasks/{b['id']}")
    assert len(call("GET", "/api/state")["tasks"]) == 1

def test_settings_file_and_import():
    tmp = Path(tempfile.mkdtemp())
    pq.SETTINGS_FILE = tmp / "settings.json"
    srv = pq.ThreadingHTTPServer(("127.0.0.1", 0), pq.Handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{srv.server_port}"
    def call(m, u, b=None):
        data = b if isinstance(b, bytes) else json.dumps(b).encode() if b is not None else None
        try: return json.load(urllib.request.urlopen(urllib.request.Request(base + u, data, method=m)))
        except urllib.error.HTTPError as e: return {"status": e.code, **json.load(e)}
    saved = lambda: json.loads(pq.SETTINGS_FILE.read_text("utf-8"))
    # the file exists (created on demand) and is what the download serves
    assert not pq.SETTINGS_FILE.exists()
    r = urllib.request.urlopen(base + "/api/settings/file")
    assert pq.SETTINGS_FILE.exists() and r.read() == pq.SETTINGS_FILE.read_bytes() and "attachment" in r.headers["Content-Disposition"]
    state = call("GET", "/api/state")
    assert state["settings_file"] == str(pq.SETTINGS_FILE.resolve()) and state["settings"]["priorities"] == pq.PRIORITIES
    # priorities are fixed: never stored, never editable, a stale key in the file is ignored
    assert "priorities" not in saved()
    call("POST", "/api/settings", {"priorities": ["x"], "theme": "dark"})
    assert "priorities" not in saved() and call("GET", "/api/state")["settings"]["priorities"] == pq.PRIORITIES
    pq.SETTINGS_FILE.write_text(json.dumps({**saved(), "priorities": ["old"]}), "utf-8")
    assert pq.load_settings()["priorities"] == pq.PRIORITIES and call("GET", "/api/state")["settings"]["theme"] == "dark"
    # lists are trimmed, de-duplicated (ignoring case) and stripped of blanks
    s = call("POST", "/api/settings", {"types": [" Gift ", "gift", "", "Commission"], "socials": ["QQ"]})
    assert s["types"] == ["Gift", "Commission"] and saved()["types"] == ["Gift", "Commission"]
    # each setting is validated
    for bad, code in [({"types": "Gift"}, "invalid_list"), ({"types": ["x" * 41]}, "invalid_list"), ({"socials": [1]}, "invalid_list"),
                      ({"title_order": ["type", "price"]}, "invalid_title_order"), ({"title_order": ["title", "title"]}, "invalid_title_order"),
                      ({"title_order": ["title", "bogus"]}, "invalid_title_order"), ({"default_priority": "Urgent"}, "invalid_priority"),
                      ({"language": "xx"}, "invalid_language"), ({"theme": "neon"}, "invalid_theme"), ({"currency": "euro"}, "invalid_currency"),
                      ({"default_due_time": "9:00"}, "invalid_time"), ({"shortcuts": "Enter"}, "invalid_shortcuts"),
                      ({"shortcuts": {"bogus": "A"}}, "invalid_shortcuts"), ({"shortcuts": {"save_task": "Ctrl+ Enter"}}, "invalid_shortcuts"),
                      ({"shortcuts": {"save_task": "Enter"}}, "invalid_shortcuts"), ({"due_warn_days": -1}, "invalid_due_settings"),
                      ({"day_hours": 0}, "invalid_due_settings"), ({"week_hours": 200}, "invalid_due_settings"), ({"work_days": [7]}, "invalid_due_settings"),
                      ({"plan_warn": "soon"}, "invalid_due_settings"), ({"plan_check": 1}, "invalid_due_settings"), ({"risk_hours": True}, "invalid_due_settings")]:  # same keys as finish_field
        assert call("POST", "/api/settings", bad)["error"] == code, bad
    s = call("POST", "/api/settings", {"work_days": [5, 1, 1], "day_hours": 10, "week_hours": 37.5})
    assert (s["work_days"], s["day_hours"], s["week_hours"]) == ([1, 5], 10, 37.5)
    # a partial shortcuts value keeps the other shortcut
    assert call("POST", "/api/settings", {"shortcuts": {"save_task": "Ctrl+S"}})["shortcuts"] == {**pq.DEFAULT_SETTINGS["shortcuts"], "save_task": "Ctrl+S"}
    assert call("POST", "/api/settings", {"shortcuts": {"cross_out": "Ctrl+X"}})["shortcuts"]["cross_out"] == "Ctrl+X"
    assert call("POST", "/api/settings", {"shortcuts": {"add_tag": "Alt+ArrowUp"}})["error"] == "invalid_shortcuts"  # same keys as move_up
    assert call("POST", "/api/settings", {"title_order": ["paid", "title", "type"], "default_priority": "Low"})["title_order"] == ["paid", "title", "type"]
    # importing a preset file: partial files are merged, unknown keys are reported and ignored
    before = saved()
    r = call("POST", "/api/settings/import", json.dumps({"theme": "light", "types": ["A", "B"], "priorities": ["x"], "extra": 1}).encode())
    assert r["applied"] == ["theme", "types"] and r["ignored"] == ["priorities", "extra"]
    assert saved()["theme"] == "light" and saved()["types"] == ["A", "B"] and saved()["socials"] == before["socials"]
    # a bad value, a non-object or junk applies nothing
    before = saved()
    assert call("POST", "/api/settings/import", json.dumps({"theme": "light", "currency": "euro"}).encode())["error"] == "invalid_currency"
    for junk in (b"[1,2]", b"not json", b"\xff\xfe\x00", b'"text"'):
        assert call("POST", "/api/settings/import", junk)["error"] == "invalid_settings_file", junk
    assert call("POST", "/api/settings/import", b"{" + b" " * pq.SETTINGS_FILE_MAX + b"}")["error"] == "file_too_big"
    assert saved() == before
    assert call("POST", "/api/settings/import", b"\xef\xbb\xbf" + json.dumps({"theme": "auto"}).encode())["applied"] == ["theme"]  # Windows editors add a BOM

def test_concurrent_writes_do_not_lose_updates():
    tmp = Path(tempfile.mkdtemp())
    pq.SETTINGS_FILE = tmp / "settings.json"
    pq.RECORDS, pq.PHOTOS = tmp / "task_records", tmp / "task_records" / "photos"
    srv = pq.ThreadingHTTPServer(("127.0.0.1", 0), pq.Handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{srv.server_port}"
    def post(u, body):
        urllib.request.urlopen(urllib.request.Request(base + u, json.dumps(body).encode(), method="POST")).read()
    patches = [{"currency": "EUR"}, {"default_due_time": "09:00"}, {"theme": "dark"}, {"default_priority": "High"}, {"types": ["A"]}, {"socials": ["B"]}]
    jobs = [threading.Thread(target=post, args=("/api/settings", p)) for p in patches]
    jobs += [threading.Thread(target=post, args=("/api/tasks", {"title": f"t{i}"})) for i in range(12)]
    failures = []
    def read_state():  # the page reads while saves happen: it must never see a half-written file
        for _ in range(150):
            try: json.load(urllib.request.urlopen(base + "/api/state"))
            except Exception as e: failures.append(repr(e))
    def keep_saving():
        for i in range(60): post("/api/settings", {"types": [f"T{i}"]})
    extra = [threading.Thread(target=read_state) for _ in range(3)] + [threading.Thread(target=keep_saving)]
    for t in jobs + extra: t.start()
    for t in jobs + extra: t.join()
    assert not failures, failures[:3]
    post("/api/settings", {"types": ["A"]})  # keep_saving ran concurrently; settle on a known value
    s = pq.load_settings()
    assert (s["currency"], s["default_due_time"], s["theme"], s["default_priority"], s["types"], s["socials"]) == ("EUR", "09:00", "dark", "High", ["A"], ["B"])
    assert sorted(t["title"] for t in pq.load_tasks()) == sorted(f"t{i}" for i in range(12))

def test_broken_settings_file_falls_back_to_defaults():
    tmp = Path(tempfile.mkdtemp())
    pq.SETTINGS_FILE = tmp / "settings.json"
    for broken in ("{not json", "[1, 2]", '{"theme": "neon"}', '{"types": "Gift"}', ""):
        pq.SETTINGS_FILE.write_text(broken, "utf-8")
        assert pq.load_settings() == {**pq.DEFAULT_SETTINGS, "priorities": pq.PRIORITIES}, broken
    pq.SETTINGS_FILE.write_bytes(b"\xef\xbb\xbf" + json.dumps({"theme": "dark"}).encode())  # a Windows editor's BOM
    assert pq.load_settings()["theme"] == "dark"

def _sandbox():
    tmp = Path(tempfile.mkdtemp())
    pq.RECORDS, pq.PHOTOS, pq.SETTINGS_FILE = tmp / "task_records", tmp / "task_records" / "photos", tmp / "s.json"
    return tmp

def _upload(data):  # what /api/upload does: a random-named file in photos/in_progress_photos/
    (pq.PHOTOS / pq.IN_PROGRESS_DIR).mkdir(parents=True, exist_ok=True)
    name = f"{uuid.uuid4().hex[:10]}.png"
    (pq.PHOTOS / pq.IN_PROGRESS_DIR / name).write_bytes(data)
    return f"task_records/photos/{pq.IN_PROGRESS_DIR}/{name}"

def _files(folder):
    return sorted(f.name for f in folder.iterdir() if f.is_file()) if folder.is_dir() else []

def _csv_photos(name, title):
    with (pq.RECORDS / name).open(newline="", encoding="utf-8-sig") as f:
        return next(r["photos"] for r in csv.DictReader(f) if r["title"] == title)

def test_photos():
    tmp = _sandbox()
    fin, wip = pq.PHOTOS / pq.FINISHED_DIR, pq.PHOTOS / pq.IN_PROGRESS_DIR
    title = "白梅 / Cat: fan?art;"
    stem = pq.photo_stem(title)
    assert not set('\\/:*?"<>|;%#') & set(stem) and stem
    # named after the title; several photos get _2, _3 ...
    a = pq.upsert({"title": title, "type": "Gift", "photos": ";".join([_upload(b"1"), _upload(b"2")])})
    assert _files(wip) == sorted([f"{stem}.png", f"{stem}_2.png"])
    assert (wip / f"{stem}.png").read_bytes() == b"1"
    # the CSV row holds each photo's address (from the project folder), and the file is really there
    addr = _csv_photos("active.csv", title)
    assert addr == f"task_records/photos/{pq.IN_PROGRESS_DIR}/{stem}.png;task_records/photos/{pq.IN_PROGRESS_DIR}/{stem}_2.png" == a["photos"]
    assert all((tmp / p).is_file() for p in addr.split(";"))
    assert pq.upsert({"title": "No pics"})["photos"] == "" and _csv_photos("active.csv", "No pics") == ""
    # changing the title renames the files
    a = pq.upsert({"id": a["id"], "title": "Dog", "photos": a["photos"]})
    assert _files(wip) == ["Dog.png", "Dog_2.png"]
    # removing a photo of an unfinished task deletes the file
    a = pq.upsert({"id": a["id"], "photos": a["photos"].split(";")[0]})
    assert _files(wip) == ["Dog.png"]
    a = pq.upsert({"id": a["id"], "photos": a["photos"] + ";" + _upload(b"3")})
    assert _files(wip) == ["Dog.png", "Dog_2.png"]
    # finishing moves them to photos/finished_task_photos; un-finishing moves them back
    a = pq.upsert({"id": a["id"], "status": "Completed"})
    assert _files(wip) == [] and _files(fin) == ["Dog.png", "Dog_2.png"]
    assert a["photos"] == f"task_records/photos/{pq.FINISHED_DIR}/Dog.png;task_records/photos/{pq.FINISHED_DIR}/Dog_2.png"
    assert _csv_photos("completed.csv", "Dog") == a["photos"]  # a finished task stays in the local csv with its photo addresses
    a = pq.upsert({"id": a["id"], "status": "WIP"})
    assert _files(fin) == [] and _files(wip) == ["Dog.png", "Dog_2.png"]
    # finished tasks keep their photos while they exist; removing one photo from a finished task deletes that file
    a = pq.upsert({"id": a["id"], "status": "Completed"})
    a = pq.upsert({"id": a["id"], "photos": a["photos"].split(";")[0]})
    assert _files(fin) == ["Dog.png"] and a["photos"].count(";") == 0
    # deleting a task deletes its photos, finished or not
    pq.delete_task(a["id"])
    assert _files(fin) == [] and [t["title"] for t in pq.load_tasks()] == ["No pics"]
    b = pq.upsert({"title": "Bee", "photos": _upload(b"b")})
    pq.delete_task(b["id"])
    assert _files(wip) == []
    # same title on two tasks never clobbers a file
    c1 = pq.upsert({"title": "Same", "photos": _upload(b"c1")})
    c2 = pq.upsert({"title": "Same", "photos": _upload(b"c2")})
    assert c1["photos"] != c2["photos"] and {(tmp / p).read_bytes() for p in (c1["photos"], c2["photos"])} == {b"c1", b"c2"}
    # an upload nobody saved can be dropped; a saved one cannot
    loose = _upload(b"loose")
    pq.delete_unsaved_photo(loose.split("/")[-1]); pq.delete_unsaved_photo(c1["photos"].split("/")[-1])
    assert not (tmp / loose).exists() and (tmp / c1["photos"]).exists()
    # WIP images: their own column, named title_WIP; filed and deleted like reference images
    w = pq.upsert({"title": "Wip", "photos": _upload(b"r"), "wip_photos": _upload(b"w1") + ";" + _upload(b"w2")})
    assert w["wip_photos"] == f"task_records/photos/{pq.IN_PROGRESS_DIR}/Wip_WIP.png;task_records/photos/{pq.IN_PROGRESS_DIR}/Wip_WIP_2.png"
    assert w["photos"] == f"task_records/photos/{pq.IN_PROGRESS_DIR}/Wip.png" and (tmp / w["wip_photos"].split(";")[1]).read_bytes() == b"w2"
    gone = w["wip_photos"].split(";")[1]
    w = pq.upsert({"id": w["id"], "wip_photos": w["wip_photos"].split(";")[0]})
    assert not (tmp / gone).exists() and (tmp / w["wip_photos"]).exists()
    pq.delete_unsaved_photo(w["wip_photos"].split("/")[-1])  # saved on the task: stays
    w = pq.upsert({"id": w["id"], "status": "Completed"})
    assert w["wip_photos"] == f"task_records/photos/{pq.FINISHED_DIR}/Wip_WIP.png"
    pq.clear_finished_photos()
    w = next(t for t in pq.load_tasks() if t["id"] == w["id"])
    assert w["photos"] == w["wip_photos"] == ""
    # clear-all deletes the finished tasks' photos and leaves no dangling addresses
    d = pq.upsert({"title": "Done", "status": "Completed", "photos": _upload(b"d")})
    assert len(pq.finished_photos()) == 1
    r = pq.clear_finished_photos()
    assert r["deleted"] == 1 and r["bytes"] > 0 and pq.finished_photos() == []
    assert next(t for t in pq.load_tasks() if t["id"] == d["id"])["photos"] == ""
    assert (tmp / c1["photos"]).exists()  # unfinished tasks are untouched

def test_reference_boards():
    tmp = _sandbox()
    # each board keeps its own files ("|" between boards), named and moved like one list; an empty board stays
    b = pq.upsert({"title": "Brd", "photos": _upload(b"1") + "||" + _upload(b"2") + ";" + _upload(b"3"), "boards": ["Client", "", " Mine "]})
    folder = f"task_records/photos/{pq.IN_PROGRESS_DIR}"
    assert b["photos"] == f"{folder}/Brd.png||{folder}/Brd_2.png;{folder}/Brd_3.png" and json.loads(b["boards"]) == ["Client", "", "Mine"]
    assert len(pq.photo_list(b)) == 3
    b = pq.upsert({"id": b["id"], "photos": b["photos"].split("|", 1)[1]})  # first board removed: its file goes
    assert not (tmp / folder / "Brd.png").exists() and b["photos"].startswith("|")
    b = pq.upsert({"id": b["id"], "status": "Completed"})
    assert b["photos"].count("|") == 1 and pq.clear_finished_photos()["deleted"] == 2
    assert next(t for t in pq.load_tasks() if t["id"] == b["id"])["photos"] == "|"
    for bad in ("x", [1], ["a"] * (pq.LIST_MAX + 1)):
        try:
            pq.upsert({"id": b["id"], "boards": bad}); assert False
        except ValueError as e:
            assert str(e) == "invalid_boards"

def test_photo_urls():
    tmp = _sandbox()
    srv = pq.ThreadingHTTPServer(("127.0.0.1", 0), pq.Handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    t = pq.upsert({"title": "白梅 头像", "photos": _upload(b"png!")})
    def get(path):
        c = http.client.HTTPConnection("127.0.0.1", srv.server_port); c.request("GET", path); r = c.getresponse(); return r.status, r.read()
    url = lambda addr: "/" + urllib.parse.quote(addr.removeprefix("task_records/"))  # what the page does with a CSV address
    assert get(url(t["photos"])) == (200, b"png!")  # non-ASCII + space in the file name
    (tmp / "secret.txt").write_text("s")
    for bad in ("/photos/../../secret.txt", "/photos/%2e%2e/%2e%2e/secret.txt", "/photos/..%2f..%2fsecret.txt", "/photos/nope.png"):
        assert get(bad)[0] == 404, bad
    pq.upsert({"id": t["id"], "status": "Completed"})
    state = json.load(urllib.request.urlopen(f"http://127.0.0.1:{srv.server_port}/api/state"))
    assert state["finished_photos"]["count"] == 1 and state["tasks"][0]["photos"].startswith(f"task_records/photos/{pq.FINISHED_DIR}/")
    assert get(url(state["tasks"][0]["photos"]))[0] == 200

def test_legacy_rows_and_migration():
    tmp = Path(tempfile.mkdtemp())
    root, pq.ROOT = pq.ROOT, tmp
    pq.RECORDS, pq.PHOTOS = tmp / "task_records", tmp / "task_records" / "photos"
    (tmp / "task records").mkdir()
    # V1 files: no currency column; photos kept as 'photos/<random>.png' (partial address, random name)
    (tmp / "task records" / "active.csv").write_text("id,title,status,photos\nab12,Old,Ready,photos/x.png\n", "utf-8-sig")
    (tmp / "task records" / "completed.csv").write_text("id,title,status,photos\nzz99,Done one,Completed,photos/y.png\n", "utf-8-sig")
    (tmp / "photos").mkdir()
    (tmp / "photos" / "x.png").write_bytes(b"1")
    (tmp / "photos" / "y.png").write_bytes(b"2")
    try: pq.migrate()
    finally: pq.ROOT = root
    assert not (tmp / "task records").exists() and not (tmp / "photos").exists()
    # photos are renamed after their task, finished ones filed away, and the csv holds the full address
    assert (pq.PHOTOS / pq.IN_PROGRESS_DIR / "Old.png").read_bytes() == b"1" and (pq.PHOTOS / pq.FINISHED_DIR / "Done one.png").read_bytes() == b"2"
    assert _csv_photos("active.csv", "Old") == f"task_records/photos/{pq.IN_PROGRESS_DIR}/Old.png"
    assert _csv_photos("completed.csv", "Done one") == f"task_records/photos/{pq.FINISHED_DIR}/Done one.png"
    old = next(t for t in pq.load_tasks() if t["title"] == "Old")
    assert old["currency"] == ""
    pq.upsert({"id": "ab12", "status": "WIP"})  # editing a legacy row must not fail
    assert next(t for t in pq.load_tasks() if t["id"] == "ab12")["status"] == "WIP"
    # uploads nobody saved (browser closed with the dialog open) are deleted on the next start; saved photos stay
    loose, top = _upload(b"x"), pq.PHOTOS / "stray.png"
    top.write_bytes(b"y")
    pq.ROOT = tmp
    try: pq.migrate()
    finally: pq.ROOT = root
    assert not (tmp / loose).exists() and not top.exists()
    assert _files(pq.PHOTOS / pq.IN_PROGRESS_DIR) == ["Old.png"] and _files(pq.PHOTOS / pq.FINISHED_DIR) == ["Done one.png"]

def test_snooze_parks_in_waitlist_and_returns():
    _sandbox()
    later, past = "2999-01-01T00:00", "2000-01-01T00:00"
    t = pq.upsert({"title": "S", "status": "WIP"})
    t = pq.upsert({"id": t["id"], "snoozed_until": later})
    assert (t["status"], t["snoozed_from"]) == ("Waitlist", "WIP")
    t = pq.upsert({"id": t["id"], "snoozed_until": "2999-02-01T00:00"})  # extending keeps the original status
    assert (t["status"], t["snoozed_from"]) == ("Waitlist", "WIP")
    t = pq.upsert({"id": t["id"], "snoozed_until": ""})  # cancel: back where it was
    assert (t["status"], t["snoozed_from"]) == ("WIP", "")
    pq.upsert({"id": t["id"], "status": "Ready"}); pq.upsert({"id": t["id"], "snoozed_until": later})
    pq.wake_snoozed()  # not over yet: stays parked
    assert pq.load_tasks()[0]["status"] == "Waitlist"
    rows = pq.load_tasks(); rows[0]["snoozed_until"] = past; pq.save_tasks(rows)
    pq.wake_snoozed()
    assert [(x["status"], x["snoozed_from"], x["snoozed_until"]) for x in pq.load_tasks()] == [("Ready", "", "")]
    pq.upsert({"id": t["id"], "snoozed_until": later})
    t = pq.upsert({"id": t["id"], "status": "Completed"})  # moved by hand while snoozed: snooze ends, no return later
    assert (t["status"], t["snoozed_from"], t["snoozed_until"]) == ("Completed", "", "")

def test_start_status_payment_and_completed_time():
    _sandbox()
    # new tasks: priority decides Waitlist or Ready (default priority Medium is ready); a status chosen by hand wins
    assert [pq.upsert({"title": p, "priority": p})["status"] for p in pq.PRIORITIES] == ["Ready"] * 3 + ["Waitlist"] * 2
    assert pq.upsert({"title": "no priority"})["status"] == "Ready"
    assert pq.upsert({"title": "by hand", "priority": "Critical", "status": "Waitlist"})["status"] == "Waitlist"
    pq.save_settings({**pq.load_settings(), "ready_priorities": ["Lowest", "Critical"]})
    assert pq.load_settings()["ready_priorities"] == ["Critical", "Lowest"]  # kept in priority order
    assert pq.save_settings({**pq.load_settings(), "insight_currencies": ["JPY", "USD", "JPY"]})["insight_currencies"] == ["JPY", "USD"]
    assert pq.upsert({"title": "m", "priority": "Medium"})["status"] == "Waitlist"
    # paid_ready: off by default; when on, paid tasks skip the waitlist unless Waitlist is chosen by hand or the task is snoozed
    assert pq.upsert({"title": "p0", "priority": "Low", "paid": True})["status"] == "Waitlist"
    pq.save_settings({**pq.load_settings(), "paid_ready": True})
    assert pq.upsert({"title": "p1", "priority": "Low", "paid": True})["status"] == "Ready"
    assert pq.upsert({"title": "p2", "priority": "Low", "paid": True, "status": "Waitlist"})["status"] == "Waitlist"
    w = pq.upsert({"title": "p3", "priority": "Low"})
    assert w["status"] == "Waitlist" and pq.upsert({"id": w["id"], "paid": True})["status"] == "Ready"
    z = pq.upsert({"title": "p4", "priority": "Low", "status": "WIP"}); z = pq.upsert({"id": z["id"], "snoozed_until": "2999-01-01T00:00"})
    assert pq.upsert({"id": z["id"], "paid": True})["status"] == "Waitlist"  # snoozed: stays parked
    try: pq.save_settings({**pq.load_settings(), "paid_ready": "yes"}); assert False
    except ValueError as e: assert str(e) == "invalid_paid_ready"
    assert pq.load_settings()["animations"] is True  # on by default
    try: pq.save_settings({**pq.load_settings(), "animations": "off"}); assert False
    except ValueError as e: assert str(e) == "invalid_animations"
    assert pq.load_settings()["confetti"] is True
    try: pq.save_settings({**pq.load_settings(), "confetti": 1}); assert False
    except ValueError as e: assert str(e) == "invalid_bool"
    assert pq.load_settings()["confetti_size"] == "medium"
    try: pq.save_settings({**pq.load_settings(), "confetti_size": "huge"}); assert False
    except ValueError as e: assert str(e) == "invalid_confetti_size"
    # payment method is kept only while paid
    t = pq.upsert({"title": "pay", "paid": True, "payment_method": " Paypal "})
    assert t["payment_method"] == "Paypal"
    assert pq.upsert({"id": t["id"], "paid": False})["payment_method"] == ""
    # completed_at: stamped when the task is finished, kept on later edits, cleared when it leaves Completed
    t = pq.upsert({"id": t["id"], "status": "Completed"})
    stamp = t["completed_at"]
    assert stamp and pq.upsert({"id": t["id"], "notes": "x"})["completed_at"] == stamp
    assert pq.upsert({"id": t["id"], "status": "WIP"})["completed_at"] == ""
    # a finished row from before completed_at existed reads its created date as the finish date
    old = pq.upsert({"id": t["id"], "status": "Completed"})
    tasks = pq.load_tasks(); next(x for x in tasks if x["id"] == old["id"])["completed_at"] = ""; pq.save_tasks(tasks)
    assert next(x for x in pq.load_tasks() if x["id"] == old["id"])["completed_at"] == old["created"]
    pq.upsert({"id": t["id"], "status": "WIP"})
    # settings: limits, priorities and icons are validated; an icon of a removed method is dropped
    for bad, code in [({"completed_limit": 0}, "invalid_completed_limit"), ({"completed_limit": "10"}, "invalid_completed_limit"),
                      ({"completed_limit": True}, "invalid_completed_limit"), ({"ready_priorities": ["Urgent"]}, "invalid_priority"),
                      ({"payment_icons": {"Paypal": "javascript:alert(1)"}}, "invalid_icon"), ({"payment_methods": [1]}, "invalid_list"),
                      ({"insight_currencies": ["usd"]}, "invalid_currency"), ({"insight_currencies": "USD"}, "invalid_currency")]:
        try: pq.save_settings({**pq.load_settings(), **bad}); assert False, bad
        except ValueError as e: assert str(e) == code, (bad, e)
    icon = "data:image/png;base64,iVBORw0KGgo="
    s = pq.save_settings({**pq.load_settings(), "payment_icons": {"Paypal": icon, "Gone": icon}, "completed_limit": 25})
    assert s["payment_icons"] == {"Paypal": icon} and s["completed_limit"] == 25
    # a settings file with the largest icon on every one of the most methods still loads
    big = "data:image/png;base64," + "A" * (pq.ICON_MAX - 22)
    names = [f"M{i}" for i in range(pq.LIST_MAX)]
    data = json.dumps({**pq.load_settings(), "payment_methods": names, "payment_icons": dict.fromkeys(names, big)}).encode()
    assert len(data) <= pq.SETTINGS_FILE_MAX and len(pq.import_settings(json.loads(data))["applied"]) > 0

def test_projects_tasks_todos():
    _sandbox()
    assert pq.upsert({"title": "old"})["kind"] == "task"  # no kind given: a task, like rows from before v3.0
    p = pq.upsert({"title": "P", "kind": "project", "status": "Waitlist"})
    t = pq.upsert({"title": "T", "kind": "task", "parent": p["id"], "status": "Waitlist"})
    d = pq.upsert({"title": "D", "kind": "todo", "parent": t["id"], "status": "Waitlist"})
    for bad, code in [({"title": "x", "kind": "epic"}, "invalid_kind"), ({"title": "x", "kind": "todo", "parent": p["id"]}, "invalid_parent"),
                      ({"title": "x", "kind": "task", "parent": "nope"}, "invalid_parent"), ({"id": t["id"], "kind": "project"}, "invalid_kind")]:
        try: pq.upsert(bad); assert False, bad
        except ValueError as e: assert str(e) == code, (bad, e)
    status = lambda x: next(r["status"] for r in pq.load_tasks() if r["id"] == x["id"])
    # a todo moved to Ready pulls its task and the task's project along; WIP too
    pq.upsert({"id": d["id"], "status": "Ready"})
    assert (status(t), status(p)) == ("Ready", "Ready")
    pq.upsert({"id": d["id"], "status": "WIP"})
    assert (status(t), status(p)) == ("WIP", "WIP")
    # parents never move back, and finishing a child doesn't finish the parent
    pq.upsert({"id": d["id"], "status": "Ready"})
    pq.upsert({"id": d["id"], "status": "Completed"})
    assert (status(t), status(p)) == ("WIP", "WIP")
    # a snoozed parent that gets pulled along is no longer snoozed
    pq.upsert({"id": t["id"], "snoozed_until": "2999-01-01T00:00"})
    pq.upsert({"id": d["id"], "status": "WIP"})
    assert next((r["status"], r["snoozed_until"]) for r in pq.load_tasks() if r["id"] == t["id"]) == ("WIP", "")
    # deleting: "keep" detaches the direct children, "delete" removes everything inside
    pq.delete_task(p["id"], "keep")
    assert next(r["parent"] for r in pq.load_tasks() if r["id"] == t["id"]) == "" and status(d) == "WIP"
    pq.delete_task(t["id"], "delete")
    assert [r["title"] for r in pq.load_tasks()] == ["old"]
    try: pq.save_settings({**pq.load_settings(), "delete_children": "maybe"}); assert False
    except ValueError as e: assert str(e) == "invalid_delete_children"
    # type icon colours and the emoji setting are validated; an item's emoji is trimmed and kept
    s = pq.save_settings({**pq.load_settings(), "kind_colors": {"task": "#ABCDEF"}, "emoji": True})
    assert s["kind_colors"] == {**pq.DEFAULT_SETTINGS["kind_colors"], "task": "#abcdef"} and s["emoji"] is True
    assert pq.DEFAULT_SETTINGS["project_order"] == "due"  # Projects page keeps its old order (priority, then due date) until changed
    for bad, code in [({"kind_colors": {"task": "red"}}, "invalid_color"), ({"kind_colors": {"epic": "#000000"}}, "invalid_color"), ({"emoji": "yes"}, "invalid_bool"), ({"project_order": "random"}, "invalid_project_order")]:
        try: pq.save_settings({**pq.load_settings(), **bad}); assert False, bad
        except ValueError as e: assert str(e) == code, (bad, e)
    e = pq.upsert({"title": "E", "emoji": " 🐶 "})
    assert next(r["emoji"] for r in pq.load_tasks() if r["id"] == e["id"]) == "🐶"
    # a crossed-out todo is finished; reopening it clears the cross
    x = pq.upsert({"title": "X", "kind": "todo", "status": "Completed", "crossed": True})
    assert (x["status"], x["crossed"]) == ("Completed", "1")
    x = pq.upsert({"id": x["id"], "status": "Waitlist"})
    assert (x["status"], x["crossed"]) == ("Waitlist", "")
    # clearing hides finished items from the board but keeps them; auto clear keeps the latest n; reopening un-clears
    for n in range(3): pq.upsert({"title": f"C{n}", "status": "Completed"})
    tasks = pq.load_tasks()
    for t in tasks: t["completed_at"] = f"2999-01-0{int(t['title'][1])+1}T10:00" if re.fullmatch(r"C\d", t["title"]) else t["completed_at"]
    pq.save_tasks(tasks)
    keep = lambda: sorted(t["title"] for t in pq.load_tasks() if t["status"] == "Completed" and not t["cleared"])
    pq.clear_completed(2)
    assert [x for x in keep() if x.startswith("C")] == ["C1", "C2"]
    c2 = next(t for t in pq.load_tasks() if t["title"] == "C2")
    assert pq.upsert({"id": c2["id"], "cleared": True})["cleared"] == "1" and pq.upsert({"id": c2["id"], "status": "WIP"})["cleared"] == ""
    assert pq.clear_completed() >= 1 and keep() == [] and any(t["title"] == "C0" for t in pq.load_tasks())
    try: pq.save_settings({**pq.load_settings(), "completed_auto_clear": -1}); assert False
    except ValueError as e: assert str(e) == "invalid_completed_limit"
    # new items sort after older ones; reorder() sets a hand-made order and checks its input
    a, b = pq.upsert({"title": "A", "kind": "todo"}), pq.upsert({"title": "B", "kind": "todo"})
    assert int(a["sort"]) <= int(b["sort"])
    pq.reorder([b["id"], a["id"]])
    assert [r["sort"] for r in pq.load_tasks() if r["id"] in (b["id"], a["id"])] == ["1", "0"]
    for bad in (None, "x", [1]):
        try: pq.reorder(bad); assert False, bad
        except ValueError as e: assert str(e) == "invalid_order"
    assert pq.load_settings()["todo_done_last"] is True
    # a new child that starts in Ready takes its Waitlist parent along
    w = pq.upsert({"title": "W", "kind": "task", "status": "Waitlist"})
    pq.upsert({"title": "R", "kind": "todo", "parent": w["id"], "status": "Ready"})
    assert next(r["status"] for r in pq.load_tasks() if r["id"] == w["id"]) == "Ready"
    # dragging a Ready child under a Waitlist parent takes that parent along too
    w2, r2 = pq.upsert({"title": "W2", "kind": "task", "status": "Waitlist"}), pq.upsert({"title": "R2", "kind": "todo", "status": "Ready"})
    pq.upsert({"id": r2["id"], "parent": w2["id"]})
    assert next(r["status"] for r in pq.load_tasks() if r["id"] == w2["id"]) == "Ready"

def test_other_sites_refused_and_locked_files_lose_nothing():
    import pathlib
    tmp = _sandbox()
    srv = pq.ThreadingHTTPServer(("127.0.0.1", 0), pq.Handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    port = srv.server_port
    def call(m, u, b=None, h={}):
        c = http.client.HTTPConnection("127.0.0.1", port)
        c.request(m, u, json.dumps(b).encode() if b is not None else None, {"Host": f"127.0.0.1:{port}", **h})
        r = c.getresponse(); return r.status, json.loads(r.read() or b"{}")
    # another website: a cross-site write, or DNS rebinding (its own name pointed at this computer) to read
    assert call("POST", "/api/tasks", {"title": "planted"}, {"Origin": "https://evil.example", "Content-Type": "text/plain"}) == (403, {"error": "forbidden"})
    assert call("GET", "/api/state", h={"Host": f"evil.example:{port}"})[0] == 403
    assert call("POST", "/api/photos/clear-finished", h={"Origin": "null"})[0] == 403
    assert pq.load_tasks() == []
    # the app's own page still works, with either address
    assert call("POST", "/api/tasks", {"title": "Mine", "status": "WIP"}, {"Origin": f"http://127.0.0.1:{port}"})[0] == 200
    assert call("GET", "/api/state", h={"Host": f"localhost:{port}"})[0] == 200
    t = pq.load_tasks()[0]
    # completed.csv open in Excel (Windows locks it): the save is refused before anything changes, and the page is told why
    real_open = pathlib.Path.open
    def locked(self, mode="r", *a, **k):
        if self.name == "completed.csv" and mode == "r+b": raise PermissionError(13, "in use")
        return real_open(self, mode, *a, **k)
    pq.save_tasks(pq.load_tasks())  # make sure completed.csv exists
    pathlib.Path.open = locked
    try:
        assert call("POST", "/api/tasks", {"id": t["id"], "status": "Completed"}) == (500, {"error": "file_locked"})
    finally:
        pathlib.Path.open = real_open
    assert [(r["title"], r["status"]) for r in pq.load_tasks()] == [("Mine", "WIP")]
    # a photo held open by another program can't be renamed: it keeps its old name and stays on the task
    t = pq.upsert({"id": t["id"], "photos": _upload(b"img")})
    real_rename = pathlib.Path.rename
    pathlib.Path.rename = lambda self, dst: (_ for _ in ()).throw(PermissionError(13, "in use"))
    try:
        done = pq.upsert({"id": t["id"], "status": "Completed"})
    finally:
        pathlib.Path.rename = real_rename
    assert done["status"] == "Completed" and pq.photo_file(done["photos"]) and pq.photo_file(done["photos"]).read_bytes() == b"img"
    srv.shutdown()

def test_time_records_stopwatch_and_wip():
    _sandbox()
    p = pq.upsert({"title": "P", "kind": "project", "priority": "Low"})
    t = pq.upsert({"title": "T", "kind": "task", "parent": p["id"], "status": "Ready"})
    d = pq.upsert({"title": "D", "kind": "todo", "parent": t["id"], "snoozed_until": "2999-01-01T00:00"})
    st = lambda i: next(x["status"] for x in pq.load_tasks() if x["id"] == i)
    # the stopwatch on a snoozed todo: it runs, the snooze ends and the todo, its task and project go to WIP
    pq.timer(d["id"])
    run = [r for r in pq.load_records() if not r["end"]]
    assert len(run) == 1 and run[0]["item"] == d["id"] and run[0]["plan"] == ""
    assert (st(d["id"]), st(t["id"]), st(p["id"])) == ("WIP", "WIP", "WIP") and not pq.load_tasks()[2]["snoozed_from"]
    # moved back by hand, it stays there; starting another item stops the first (a sub-second record isn't kept)
    pq.upsert({"id": d["id"], "status": "Ready"})
    pq.timer(t["id"])
    assert [r["item"] for r in pq.load_records() if not r["end"]] == [t["id"]] and st(d["id"]) == "Ready"
    pq.timer("")
    assert all(r["end"] for r in pq.load_records())
    for bad in ("nope", None):
        try: pq.timer(bad) if bad else pq.save_record({"item": "nope", "start": "2026-01-01T10:00", "end": "2026-01-01T11:00"}); assert False
        except ValueError as e: assert str(e) == "invalid_item"
    # calendar blocks: validated; after now = planned (no move to WIP), before now = time spent (moves it)
    for bad in ({"start": "2026-01-01T11:00", "end": "2026-01-01T10:00"}, {"start": "x", "end": "2026-01-01T10:00"},
                {"start": "2026-01-01T10:00", "end": ""}, {"start": "2026-01-01T10:00+08:00", "end": "2026-01-01T11:00"}, {"id": "missing"}):
        try: pq.save_record({"item": d["id"], **bad}); assert False, bad
        except ValueError as e: assert str(e) == "invalid_time_record", bad
    plan = pq.save_record({"item": d["id"], "start": "2999-01-01T10:00", "end": "2999-01-01T11:30", "note": " sketch "})
    assert plan["plan"] == "1" and plan["start"] == "2999-01-01T10:00:00" and plan["note"] == "sketch" and st(d["id"]) == "Ready"
    plan = pq.save_record({"id": plan["id"], "note": "lines"})  # an edit keeps it planned
    assert plan["plan"] == "1" and plan["end"] == "2999-01-01T11:30:00"
    # a planned block whose end has passed is logged as time spent; one still running stays planned
    recs = pq.load_records()
    passed = {**plan, "id": "passed1", "start": "2026-01-01T09:00:00", "end": "2026-01-01T09:30:00"}
    ongoing = {**plan, "id": "ongoing1", "start": "2026-01-01T09:00:00"}
    pq.save_records(recs + [{**dict.fromkeys(pq.TIME_FIELDS, ""), **x} for x in (passed, ongoing)])
    pq.log_passed_plans()
    flags = {r["id"]: r["plan"] for r in pq.load_records()}
    assert (flags["passed1"], flags["ongoing1"], flags[plan["id"]]) == ("", "1", "1") and st(d["id"]) == "WIP"
    pq.save_records(recs)
    pq.upsert({"id": d["id"], "status": "Ready"})
    pq.save_settings({**pq.load_settings(), "records_to_wip": False})
    pq.save_record({"id": plan["id"], "start": "2026-01-01T10:00", "end": "2026-01-01T11:00"})  # moved into the past: now time spent
    assert next(r for r in pq.load_records() if r["id"] == plan["id"])["plan"] == "" and st(d["id"]) == "Ready"  # setting off: stays
    # deleting an item deletes its records; a synced one leaves its event to be deleted at the next sync
    recs = pq.load_records()
    for r in recs: r["gcal_id"] = "ev" + r["id"]
    pq.save_records(recs)
    pq.delete_task(t["id"], "delete")
    assert pq.load_records() == [] and sorted(e for _, e in pq.gload()["trash"]) == sorted("ev" + r["id"] for r in recs)

def test_google_calendar_jobs_and_config():
    _sandbox()
    words = {"gcal_spent": "Spent", "gcal_planned": "Planned", "kind_task": "Task", "notes": "Notes", "High": "Hoch"}  # a missing word shows its key
    p = pq.upsert({"title": "Proj", "kind": "project"})
    t = pq.upsert({"title": "Paint", "kind": "task", "parent": p["id"], "emoji": "🎨", "priority": "High", "due": "2026-03-05T18:00", "notes": "big one"})
    r = pq.save_record({"item": t["id"], "start": "2026-03-01T10:00", "end": "2026-03-01T11:00", "note": "base"})
    pq.timer(t["id"])  # running: not sent until it stops
    (rid, cal, ev, body, h), = pq.gcal_jobs(pq.load_records(), pq.load_tasks(), words, "primary")
    assert (rid, cal, ev) == (r["id"], "primary", "") and body["summary"] == "🎨 Paint"
    assert body["description"] == "Spent\nProj\nbase\n\nTask · WIP · priority: Hoch · due_short: 2026-03-05 18:00\nNotes: big one", body["description"]  # the item's basics follow
    assert body["start"]["dateTime"].startswith("2026-03-01T10:00:00") and body["start"]["dateTime"][19] in "+-"  # local offset added
    recs = pq.load_records()
    for x in recs:
        if x["id"] == rid: x["gcal_id"], x["gcal_hash"] = "ev1", h
    pq.save_records(recs)
    assert pq.gcal_jobs(pq.load_records(), pq.load_tasks(), words, "primary") == []  # unchanged: nothing to send
    pq.upsert({"id": p["id"], "title": "Proj 2"})  # renaming a parent changes the event: sent again, to the same event
    assert [(j[0], j[2]) for j in pq.gcal_jobs(pq.load_records(), pq.load_tasks(), words, "primary")] == [(rid, "ev1")]
    pq.upsert({"id": t["id"], "type": "Commission"})  # the drawing type leads the title
    assert pq.gcal_jobs(pq.load_records(), pq.load_tasks(), words, "primary")[0][3]["summary"] == "🎨 Commission - Paint"
    # the title matches the page (socials, price, paid) and the note carries the client's contacts
    pq.upsert({"id": t["id"], "price": "35.65", "currency": "USD", "paid": "1", "payment_method": "Vgen", "client_name": "Mini",
               "client_email": "mini@example.com", "client_socials": json.dumps([{"net": "Vgen", "handle": "Minithemarten"}])})
    b = pq.gcal_jobs(pq.load_records(), pq.load_tasks(), {**words, "yes": "Paid"}, "primary")[0][3]
    assert b["summary"] == "🎨 Commission - Vgen - Paint - 35.65USD - Paid", b["summary"]
    for line in ("price: 35.65 USD · Paid (Vgen)", "client_name: Mini", "client_email: mini@example.com", "Vgen: Minithemarten"):
        assert line in b["description"].split("\n"), (line, b["description"])
    assert pq.gcal_jobs(pq.load_records(), pq.load_tasks(), words, "primary", {**pq.DEFAULT_SETTINGS, "title_order": ["title", "type"]})[0][3]["summary"] == "🎨 Paint - Commission"
    pq.upsert({"id": t["id"], "price": "", "paid": "", "client_name": "", "client_email": "", "client_socials": "[]"})
    # settings: the secret is kept when left blank and never shown; another calendar moves the events
    pq.google_config({"client_id": "cid", "client_secret": "S3CRET", "calendar_id": ""})
    pq.google_config({"client_id": "cid", "client_secret": "", "calendar_id": "x@group.calendar.google.com"})
    g, s = pq.gload(), pq.google_status()
    assert g["client_secret"] == "S3CRET" and "S3CRET" not in json.dumps(s) and s["calendar_id"] == "x@group.calendar.google.com" and not s["connected"]
    assert g["trash"] == [["primary", "ev1"]] and all(not x["gcal_id"] for x in pq.load_records())
    for bad in ({"client_id": "a b"}, {"calendar_id": "x" * 301}, {"client_id": 5}, []):
        try: pq.google_config(bad); assert False, bad
        except ValueError as e: assert str(e) == "invalid_google"
    # signing in builds Google's address with PKCE; a return that we didn't start is refused
    u = urllib.parse.urlsplit(pq.google_auth_url(8765)); q = urllib.parse.parse_qs(u.query)
    assert u.netloc == "accounts.google.com" and q["redirect_uri"] == ["http://127.0.0.1:8765/oauth/google"] and q["code_challenge_method"] == ["S256"]
    pq.google_finish("state=forged&code=x", 8765)
    assert pq.google_status()["error"] == "google_state" and not pq.google_status()["connected"]
    pq.google_sync()  # not connected: does nothing, touches no network
    # wrong shapes are refused with a code, not a crash; the page can't choose a new item's id
    for bad in ([], {"id": "nope", "title": "x"}):
        try: pq.upsert(bad); assert False, bad
        except ValueError as e: assert str(e) == "invalid_task"
    try: pq.clean_settings({**pq.DEFAULT_SETTINGS, "title_order": [["title"]]}); assert False
    except ValueError as e: assert str(e) == "invalid_title_order"
    # planned work carries its reminder to Google; time spent and old records ("") don't
    pl = pq.save_record({"item": t["id"], "start": "2999-01-01T10:00", "end": "2999-01-01T11:00", "remind": "30"})
    off = pq.save_record({"item": t["id"], "start": "2999-01-02T10:00", "end": "2999-01-02T11:00", "remind": "off"})
    by = {j[0]: j[3] for j in pq.gcal_jobs(pq.load_records(), pq.load_tasks(), words, "primary")}
    assert by[pl["id"]]["reminders"] == {"useDefault": False, "overrides": [{"method": "popup", "minutes": 30}]}
    assert by[off["id"]]["reminders"] == {"useDefault": False, "overrides": []} and "reminders" not in by[rid]
    for bad in ("-5", "x", "40321"):
        try: pq.save_record({"id": pl["id"], "remind": bad}); assert False, bad
        except ValueError as e: assert str(e) == "invalid_time_record"


def test_google_link_with_a_fake_google():
    """The whole Google Calendar link against a stand-in for Google: sign-in, copy, change, token refresh, delete, revoked access."""
    _sandbox()
    calls, events, fail, auth = [], {}, {}, {}

    def fake(method, url, token=None, body=None, form=None):
        calls.append((method, url, token))
        if url == pq.GOOGLE_TOKEN:
            if fail.get("token"):
                raise urllib.error.HTTPError(url, fail["token"], "denied", {}, io.BytesIO(b""))
            if form["grant_type"] == "authorization_code":  # PKCE: the verifier must match the challenge sent to the sign-in page
                assert base64.urlsafe_b64encode(hashlib.sha256(form["code_verifier"].encode()).digest()).rstrip(b"=").decode() == auth["challenge"]
                assert form["code"] == "c0de" and form["redirect_uri"] == "http://127.0.0.1:8765/oauth/google" and form["client_secret"] == "sec"
                return {"access_token": "A1", "refresh_token": "R1", "expires_in": 3600}
            assert form["refresh_token"] == "R1"
            return {"access_token": "A2", "expires_in": 3600}
        assert token in ("A1", "A2") and url.startswith("/calendars/primary/events")
        if method == "GET":
            return {"items": [{"summary": "Dentist", "start": {"dateTime": "2026-03-01T09:00:00+08:00"}, "end": {"dateTime": "2026-03-01T10:00:00+08:00"},
                               "htmlLink": "https://www.google.com/calendar/event?eid=x"},
                              {"summary": "Trip", "start": {"date": "2026-03-01"}, "end": {"date": "2026-03-03"}, "htmlLink": "javascript:alert(1)"},
                              {"summary": "Paint", "start": {"dateTime": "x"}, "end": {"dateTime": "x"}, "extendedProperties": {"private": {"pupqueue": "r1"}}},
                              {"status": "cancelled", "start": {}, "end": {}}]}
        if method == "POST":
            if body["id"] in events:
                raise urllib.error.HTTPError(url, 409, "duplicate", {}, io.BytesIO(b""))
            events[body["id"]] = body
            if fail.pop("reply", None):  # Google made the event, but its answer never arrived
                raise urllib.error.URLError("timed out")
            return {"id": body["id"]}
        eid = url.rsplit("/", 1)[1]
        if method == "PATCH":
            events[eid] = body
        else:
            del events[eid]
        return {}

    real, pq.google_call = pq.google_call, fake
    try:
        pq.google_config({"client_id": "cid", "client_secret": "sec", "calendar_id": ""})
        q = urllib.parse.parse_qs(urllib.parse.urlsplit(pq.google_auth_url(8765)).query)
        auth["challenge"] = q["code_challenge"][0]
        assert q["access_type"] == ["offline"] and q["scope"] == [pq.GOOGLE_SCOPE]
        pq.google_finish(urllib.parse.urlencode({"state": q["state"][0], "code": "c0de"}), 8765)
        st = pq.google_status()
        assert st["connected"] and not st["error"] and "R1" not in json.dumps(st)  # tokens never reach the page
        # the calendar's own events are read for the Calendar page; PupQueue's own and cancelled ones are left out, and only https links kept
        assert pq.google_events("2026-03-01T00:00", "2026-03-08T00:00") == [
            {"title": "Dentist", "start": "2026-03-01T09:00:00+08:00", "end": "2026-03-01T10:00:00+08:00", "all_day": False, "link": "https://www.google.com/calendar/event?eid=x"},
            {"title": "Trip", "start": "2026-03-01", "end": "2026-03-03", "all_day": True, "link": ""}]
        assert "timeMin=2026-03-01T00%3A00%3A00" in calls[-1][1] and calls[-1][0] == "GET"
        try: pq.google_events("soon", "later"); assert False
        except ValueError as e: assert str(e) == "invalid_request"
        # a record is copied once; nothing is sent again while it is unchanged
        t = pq.upsert({"title": "Paint", "kind": "task"})
        r = pq.save_record({"item": t["id"], "start": "2026-03-01T10:00", "end": "2026-03-01T11:00"})
        pq.google_sync()
        (eid, body), = events.items()
        assert body["summary"] == "Paint" and pq.load_records()[0]["gcal_id"] == eid and pq.google_status()["synced"]
        n = len(calls)
        pq.google_sync()
        assert len(calls) == n
        # a change after the access token ran out: a new token is fetched and the same event is updated
        pq.save_record({"id": r["id"], "note": "lines"})
        g = pq.gload(); g["expires"] = 0; pq.gsave(g)
        pq.google_sync()
        assert list(events) == [eid] and "\nlines\n\n" in events[eid]["description"] and calls[-1][0] == "PATCH" and calls[-1][2] == "A2"
        # an answer lost on the way: the next sync updates the event it made instead of making a second one
        fail["reply"] = 1
        r2 = pq.save_record({"item": t["id"], "start": "2026-03-01T12:00", "end": "2026-03-01T13:00"})
        pq.google_sync()
        assert pq.google_status()["error"] == "google_offline" and len(events) == 2
        pq.google_sync()
        assert len(events) == 2 and calls[-1][0] == "PATCH" and [r["gcal_id"] for r in pq.load_records()] == [eid, "pq" + r2["id"]]
        # deleting the record deletes the event
        pq.drop_records(lambda x: True)
        pq.google_sync()
        assert events == {} and pq.gload()["trash"] == []
        # access withdrawn in the Google account: shown as "connect again", and nothing is lost
        g = pq.gload(); g["expires"] = 0; pq.gsave(g)
        fail["token"] = 401
        pq.save_record({"item": t["id"], "start": "2026-03-02T10:00", "end": "2026-03-02T11:00"})
        pq.google_sync()
        st = pq.google_status()
        assert st["error"] == "google_reconnect" and not st["connected"] and len(pq.load_records()) == 1 and not pq.load_records()[0]["gcal_id"]
        # a sign-in Google refuses is reported, not crashed on
        q = urllib.parse.parse_qs(urllib.parse.urlsplit(pq.google_auth_url(8765)).query)
        fail["token"] = 400
        pq.google_finish(urllib.parse.urlencode({"state": q["state"][0], "code": "c0de"}), 8765)
        assert pq.google_status()["error"] == "google_failed" and not pq.google_status()["connected"]
    finally:
        pq.google_call = real


def test_first_run_creates_data_files():
    tmp = Path(tempfile.mkdtemp())
    saved = pq.RECORDS, pq.PHOTOS, pq.SETTINGS_FILE
    pq.RECORDS, pq.PHOTOS, pq.SETTINGS_FILE = tmp / "task_records", tmp / "task_records" / "photos", tmp / "settings.json"
    try:
        pq.ensure_data_files()
        for f in ("task_records/active.csv", "task_records/completed.csv", "task_records/time_records.csv", "settings.json"):
            assert (tmp / f).is_file(), f
        assert (tmp / "task_records" / "photos" / pq.FINISHED_DIR).is_dir() and (tmp / "task_records" / "photos" / pq.IN_PROGRESS_DIR).is_dir()
        assert pq.load_tasks() == [] and pq.load_records() == []
        # a deleted file comes back without touching the data in the others
        pq.save_tasks([{**{k: "" for k in pq.FIELDS}, "id": "a1", "title": "Keep", "status": "Ready"}])
        (tmp / "task_records" / "completed.csv").unlink()
        pq.ensure_data_files()
        assert [t["title"] for t in pq.load_tasks()] == ["Keep"] and (tmp / "task_records" / "completed.csv").is_file()
    finally:
        pq.RECORDS, pq.PHOTOS, pq.SETTINGS_FILE = saved


def test_server_stops_when_pages_close():
    srv = pq.ThreadingHTTPServer(("127.0.0.1", 0), pq.Handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    post = lambda path, body: urllib.request.urlopen(urllib.request.Request(f"http://127.0.0.1:{srv.server_port}{path}", body.encode(), method="POST"))
    saved = dict(pq.TABS), pq.EMPTY_GRACE_S
    try:
        post("/api/ping", "abc123")
        assert "abc123" in pq.TABS and "_start" not in pq.TABS
        post("/api/ping", "../bad id")  # not a page id: ignored
        assert "../bad id" not in pq.TABS
        post("/api/bye", "abc123")
        assert "abc123" not in pq.TABS
        try:  # another website can't keep the server alive
            urllib.request.urlopen(urllib.request.Request(f"http://127.0.0.1:{srv.server_port}/api/ping", b"evil1", {"Origin": "http://evil.com"}, method="POST"))
            assert False, "foreign ping accepted"
        except urllib.error.HTTPError as e:
            assert e.code == 403 and "evil1" not in pq.TABS
        # the watcher keeps the server while a page is open, and stops it once none is left
        pq.EMPTY_GRACE_S = 1
        pq.TABS.clear(); pq.TABS["p1"] = pq.time.time()
        stopped = threading.Event()
        fake = type("S", (), {"shutdown": lambda self: stopped.set()})()
        threading.Thread(target=pq.watch_tabs, args=(fake,), daemon=True).start()
        assert not stopped.wait(2.5)
        pq.TABS.pop("p1")
        assert stopped.wait(4)
    finally:
        pq.TABS.clear(); pq.TABS.update(saved[0]); pq.EMPTY_GRACE_S = saved[1]
        srv.shutdown()


def test_timeline_and_pinned():
    _sandbox()
    t = pq.upsert({"title": "T", "timeline": " 2026-12 "})
    assert t["timeline"] == "2026-12" and t["pinned"] == ""
    t = pq.upsert({"id": t["id"], "timeline": "2027-02-28", "pinned": True})
    assert (t["timeline"], t["pinned"]) == ("2027-02-28", "1")
    for bad in ("2026-13", "2027-02-30", "2026-1", "26-12", "2026-12-1", "soon"):
        try:
            pq.upsert({"id": t["id"], "timeline": bad}); assert False, bad
        except ValueError as e:
            assert str(e) == "invalid_timeline"
    t = pq.upsert({"id": t["id"], "timeline": "", "pinned": False})
    assert (t["timeline"], t["pinned"]) == ("", "") and pq.load_tasks()[0]["title"] == "T"
