"""PupQueue - commission queue tracker. Stdlib only. Run: python pupqueue.py [port]"""
import base64, csv, hashlib, json, math, mimetypes, os, re, secrets, shutil, subprocess, sys, threading, time, urllib.error, urllib.request, uuid, webbrowser
from datetime import datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, quote, unquote, urlencode, urlsplit

VERSION, AUTHOR, YEAR = "5.12.1", "北原啸ChienDNorth", 2026
ROOT = Path(sys.executable).parent if getattr(sys, "frozen", False) else Path(__file__).parent  # user data sits next to the exe
BUNDLE = Path(getattr(sys, "_MEIPASS", ROOT))  # static/ and locales/ are unpacked here when run as an exe
RECORDS = ROOT / "task_records"
PHOTOS = RECORDS / "photos"
SETTINGS_FILE = ROOT / "settings.json"
FIELDS = ["id", "title", "type", "priority", "price", "currency", "paid", "paid_amount", "paid_time", "payment_method",
          "estimate_min", "due", "client_name", "client_email", "client_socials",
          "notes", "photos", "status", "snoozed_until", "snoozed_from", "created", "completed_at", "kind", "parent", "emoji", "crossed", "sort", "cleared", "wip_photos", "timeline", "pinned", "boards"]  # boards: JSON list of reference board names ("" = numbered default), photos holds their files split by "|"; timeline: planned "YYYY-MM" or "YYYY-MM-DD"; snoozed_from: status to return to when the snooze ends
STATUSES = ["Waitlist", "Ready", "WIP", "Completed"]
PARENT_KIND = {"project": "", "task": "project", "todo": "task"}  # a project holds tasks, a task holds todos
DELETE_CHILDREN = ("ask", "delete", "keep")  # what deleting a project or task does to the items inside it
PRIORITIES = ["Critical", "High", "Medium", "Low", "Lowest"]  # fixed, highest first; the icon shows one bar per level
TITLE_PARTS = ["type", "social", "title", "price", "paid"]
DEFAULT_SETTINGS = {
    "language": "en",
    "types": ["Gift", "Self Project", "Drawing Swap", "Commission", "Else"],
    "default_priority": "Medium",
    "socials": ["QQ", "Twitter", "Vgen", "Mihuashi"],
    "currency": "",  # "" = follow the language (en -> USD, zh -> CNY, see locales/*.json)
    "insight_currencies": [],  # currencies Insights shows unfolded under Earned; [] = all of them
    "theme": "auto",  # auto = follow the system, or light / dark
    "default_due_time": "00:00",  # time of day filled in when a due date is picked
    "title_order": list(TITLE_PARTS),  # parts of the displayed title, in order
    "shortcuts": {"save_task": "Shift+Enter", "finish_field": "Enter", "move_up": "Alt+ArrowUp", "move_down": "Alt+ArrowDown", "cross_out": "X", "add_tag": ","},  # written like the page records them
    "completed_limit": 10,  # how many of the latest completed tasks the board shows
    "completed_auto_clear": 0,  # 0 = never; else keep only this many uncleared completed items, clearing the oldest
    "ready_priorities": ["Critical", "High", "Medium"],  # new tasks with these priorities start in Ready, the rest in Waitlist
    "paid_ready": False,  # a task that is (or becomes) paid goes from Waitlist to Ready
    "animations": True,  # off = the page shows no animations (the Mark done countdown bar still runs)
    "confetti": True,  # confetti over the page on Mark done
    "confetti_size": "medium",  # small, medium or big: how many bits, how large and how high they fly
    "payment_methods": ["Wechat", "Alipay", "Paypal", "Stripe", "Zelle", "Venmo", "Vgen"],
    "payment_icons": {},  # method -> small image as a data URL; a method without one shows a letter badge
    "agile": False,  # on = projects, tasks and todos are called initiatives, epics and stories
    "todos_on_board": False,
    "delete_children": "ask",
    "kind_colors": {"project": "#8b5cf6", "task": "#3b82f6", "todo": "#22a06b"},  # colour of the round type icon before each title
    "emoji": False,  # on = each item can show an emoji before its title
    "todo_done_last": True,  # done and crossed-out todos move to the bottom of their list
    "project_order": "due",  # Projects page: priority first, then "due" date or the dragged order ("priority"); "hand" = the dragged order only
    "records_to_wip": True,  # time recorded on a Waitlist or Ready item moves it to WIP
    "ref_boards_max": 3,  # how many reference boards an item can have
    "upload_formats": [],  # file extensions allowed for reference and WIP images; [] = any file
    "wip_on_cards": False,  # WIP images show in the details only, unless this puts them on the cards too
    "due_warn_days": 7,  # a due date this many days away or closer turns yellow; 0 = off
    "plan_check": True,  # check estimates against the work hours below: a due date that can't be met turns yellow
    "work_days": [1, 2, 3, 4, 5],  # days of the week worked, 0 = Sunday (as JavaScript counts them)
    "day_hours": 8,  # most hours worked in a day
    "week_hours": 40,  # most hours worked in a week (Monday to Sunday)
    "plan_warn": "risk",  # "late" = warn only when it can't be finished in time; "risk" = also when less than risk_hours are spare
    "risk_hours": 4,
}
TIME_FIELDS = ["id", "item", "start", "end", "plan", "note", "remind", "gcal_id", "gcal_hash"]  # end "" = the stopwatch runs; plan "1" = planned, not worked yet; remind = minutes before, "off" or "" (Google's default)
SHORTCUT_RE = re.compile(r"((Ctrl|Alt|Shift|Meta)\+)*[^\s+]{1,20}")
PAGES = {"/": "queue", "/queue": "queue", "/board": "board", "/projects": "projects", "/calendar": "calendar", "/insights": "insights", "/settings": "settings"}  # address -> static/<name>.html
ASSETS = {"/css/style.css": "text/css", **{f"/js/{n}.js": "text/javascript" for n in ("common", "queue", "board", "projects", "calendar", "insights", "settings")}}  # a fixed list: no other file can be asked for
FINISHED_DIR, IN_PROGRESS_DIR = "finished_task_photos", "in_progress_photos"  # inside the photos folder
PHOTO_KEYS = {"photos": "", "wip_photos": "_WIP"}  # csv column -> what its files' names add to the title (reference images, WIP images)
RESERVED_NAME = re.compile(r"CON|PRN|AUX|NUL|COM\d|LPT\d")
TABS = {"_start": time.time()}  # open page id -> its last ping; "_start" stops a server whose browser never opened
TAB_GONE_S, EMPTY_GRACE_S = 180, 10  # a background tab may ping only once a minute; the grace covers moving to another page
DATA_LOCK = threading.Lock()  # requests run in threads: writes must not interleave, and nobody may read a file while it is replaced (Windows refuses)
ICON_MAX, LIST_MAX = 20_000, 50  # characters per icon, items per list
PHOTO_MAX = 50_000_000  # bytes per uploaded photo
RUNNABLE = {"exe", "com", "bat", "cmd", "msi", "scr", "pif", "cpl", "msc", "vbs", "vbe", "js", "jse", "wsf", "wsh", "hta", "ps1",
            "lnk", "url", "reg", "jar", "app", "sh", "command", "py", "pyw", "pyz", "pyc", "chm", "msix", "msixbundle", "appx", "appxbundle",
            "appinstaller", "application", "msp", "mst", "diagcab", "xll", "wsc", "sct", "scf", "ws", "psm1",
            "iso", "img", "vhd", "vhdx", "appref-ms", "settingcontent-ms", "website", "library-ms", "search-ms", "searchconnector-ms",
            "xbap", "docm", "dotm", "xlsm", "xltm", "xlam", "pptm", "potm", "ppam", "ppsm", "sldm"}  # opening these runs a program: a client's file is never launched from a click
INLINE_TYPES = {"application/pdf", "text/plain"}  # besides images, audio and video: files the browser may show itself
ICON_RE = re.compile(r"data:image/(png|jpeg|gif|webp);base64,[A-Za-z0-9+/]+={0,2}")
SETTINGS_FILE_MAX = LIST_MAX * ICON_MAX + 100_000  # room for an icon on every payment method
UNITS = {**dict.fromkeys(("min", "mins", "minute", "minutes", "m", "分", "分钟"), 1),
         **dict.fromkeys(("h", "hr", "hrs", "hour", "hours", "时", "小时"), 60),
         **dict.fromkeys(("d", "day", "days", "天", "日"), 1440)}
_ATOM = r"[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+"
EMAIL_RE = re.compile(rf"{_ATOM}(?:\.{_ATOM})*@(?:[A-Za-z0-9](?:[A-Za-z0-9-]{{0,61}}[A-Za-z0-9])?\.)+[A-Za-z]{{2,}}")


def parse_duration(text):
    """'70min'->70, '0.5h'->30, '1d2h'->1560, '1h30'->90, '1min30'->1; a bare number means minutes. '' -> ''."""
    text = re.sub(r"[\s,]", "", "" if text is None else str(text).lower())
    if not text:
        return ""
    toks = re.findall(r"(\d+(?:\.\d+)?)([^\d.]*)", text)
    if not toks or "".join(n + u for n, u in toks) != text:
        raise ValueError("invalid_estimate")
    total = 0
    for i, (n, u) in enumerate(toks):
        if u in UNITS:
            total += float(n) * UNITS[u]
        elif u == "" and i == len(toks) - 1:
            if not (i and UNITS[toks[i - 1][1]] == 1):  # after minutes it would be seconds, which aren't kept: '1min30' -> 1
                total += float(n)  # unit omitted -> minutes
        else:
            raise ValueError("invalid_estimate")
    if not math.isfinite(total):  # hundreds of digits overflow to inf
        raise ValueError("invalid_estimate")
    return math.floor(total + 0.5)  # round half up: round() would give 0.5 -> 0 but 1.5 -> 2


def format_duration(minutes):
    if minutes in ("", None):
        return ""
    d, rest = divmod(int(minutes), 1440)
    h, m = divmod(rest, 60)
    return "".join(f"{v}{u}" for v, u in ((d, "d"), (h, "h"), (m, "min")) if v) or "0min"


def migrate():
    """Move data from the V1 layout ('task records/', photos/) into task_records/, and tidy existing photos."""
    old = ROOT / "task records"
    if old.is_dir() and not RECORDS.exists():
        old.rename(RECORDS)
    old_photos = ROOT / "photos"
    if old_photos.is_dir():
        PHOTOS.mkdir(parents=True, exist_ok=True)
        for f in old_photos.iterdir():
            shutil.move(str(f), PHOTOS / f.name)
        old_photos.rmdir()
    tasks = load_tasks()  # bring existing photos in line: named after the task, full address in the CSV
    stored = [[t[k] for k in PHOTO_KEYS] for t in tasks]
    for t in tasks:
        organize_photos(t)
    if [[t[k] for k in PHOTO_KEYS] for t in tasks] != stored:
        save_tasks(tasks)
    used = {p for t in tasks for p in photo_list(t)}
    for d in (PHOTOS, PHOTOS / IN_PROGRESS_DIR):  # uploads from a dialog that was never saved (the browser closed first)
        for f in d.glob("*") if d.is_dir() else []:
            if f.is_file() and photo_rel(f.resolve()) not in used:
                f.unlink()


def norm_photo(rel):
    return rel if rel.startswith(RECORDS.name + "/") else f"{RECORDS.name}/{rel}"  # early V1.2 rows held 'photos/x.png'


def photo_list(t, keys=PHOTO_KEYS):
    return [norm_photo(p) for k in keys for p in re.split(r"[;|]", t[k] if t else "") if p]


def open_file(f):
    """Open a file in the computer's own app for its kind, as a double-click would."""
    if sys.platform == "win32":
        os.startfile(f)
    else:
        subprocess.Popen(["open" if sys.platform == "darwin" else "xdg-open", str(f)])


def photo_file(rel):
    """Existing file for a stored address like 'task_records/photos/a.png'; None if missing or outside the photos folder."""
    p = (RECORDS.parent / norm_photo(rel)).resolve()
    return p if p.is_relative_to(PHOTOS.resolve()) and p.is_file() else None


def photo_rel(p):
    """The address kept in the CSV: the photo's path from the project folder, e.g. task_records/photos/Title.png."""
    return p.relative_to(RECORDS.parent.resolve()).as_posix()


def photo_stem(title):
    s = re.sub(r'[\\/:*?"<>|;%#\x00-\x1f]', "_", title).strip(" .")[:60].strip(" .")
    return (s or "task") + "_" if not s or RESERVED_NAME.fullmatch(s.upper()) else s


def free_path(folder, stem, suffix):
    n = 1
    while (dst := folder / f"{stem}{'' if n == 1 else f'_{n}'}{suffix}").exists():
        n += 1
    return dst


def organize_photos(t):
    """Name photos after the task title (title.png, title_2.png, title_WIP.png, ...); in photos/finished_task_photos/ once completed, else photos/in_progress_photos/."""
    folder = (PHOTOS / (FINISHED_DIR if t["status"] == "Completed" else IN_PROGRESS_DIR)).resolve()
    for key, tail in PHOTO_KEYS.items():
        stem, kept, boards = photo_stem(t["title"]) + tail, [], []
        for board in t[key].split("|"):  # each reference board keeps its own files, in order
            mine = []
            for rel in (norm_photo(p) for p in board.split(";") if p):
                src = photo_file(rel)
                if not src or src in kept:
                    continue  # missing file or duplicate reference
                if src.parent != folder or not re.fullmatch(re.escape(stem) + r"(_\d+)?", src.stem):
                    folder.mkdir(parents=True, exist_ok=True)
                    dst = free_path(folder, stem, src.suffix)
                    try:
                        src = src.rename(dst)
                    except OSError:  # open in another program (Windows): keep the old name, a later save tidies it
                        pass
                kept.append(src)
                mine.append(src)
            boards.append(";".join(photo_rel(p) for p in mine))
        t[key] = "|".join(boards)


def discard_photo(rel):
    if src := photo_file(rel):
        src.unlink()


def finished_photos():
    d = PHOTOS / FINISHED_DIR
    return [f for f in d.iterdir() if f.is_file()] if d.is_dir() else []


def clear_finished_photos():
    files = finished_photos()
    out = {"deleted": len(files), "bytes": sum(f.stat().st_size for f in files)}
    gone = {photo_rel(f.resolve()) for f in files}
    for f in files:
        f.unlink()
    tasks = load_tasks()
    for t in tasks:  # leave no dangling references in the completed tasks
        for k in PHOTO_KEYS:
            t[k] = "|".join(";".join(p for p in b.split(";") if p and norm_photo(p) not in gone) for b in t[k].split("|"))  # boards stay apart
    save_tasks(tasks)
    return out


def delete_unsaved_photo(name):
    """Remove an uploaded photo that no task references (dialog cancelled / thumbnail removed before saving)."""
    rel = f"{RECORDS.name}/photos/{IN_PROGRESS_DIR}/{name}"
    f = photo_file(rel)
    if f and f.parent == (PHOTOS / IN_PROGRESS_DIR).resolve() and not any(rel in photo_list(t) for t in load_tasks()):
        f.unlink()


def load_settings():
    s = dict(DEFAULT_SETTINGS)
    if SETTINGS_FILE.exists():
        try:
            saved = json.loads(SETTINGS_FILE.read_text(encoding="utf-8-sig"))
            s = clean_settings({**s, **{k: v for k, v in saved.items() if k in DEFAULT_SETTINGS}})  # a leftover "priorities" key is ignored
        except (ValueError, AttributeError, TypeError):  # a hand-edited file that is broken: run on the defaults instead of failing
            s = dict(DEFAULT_SETTINGS)
    return {**s, "priorities": PRIORITIES}


def clean_settings(s):
    """Validate and normalise a settings dict (it comes from the page or an uploaded file); returns only the known keys."""
    out = {k: s[k] for k in DEFAULT_SETTINGS if k in s}

    def need(ok, code):
        if not ok:
            raise ValueError(code)
    need(isinstance(out["language"], str) and out["language"] in [f.stem for f in (BUNDLE / "locales").glob("*.json")], "invalid_language")
    need(out["theme"] in ("auto", "light", "dark"), "invalid_theme")
    need(isinstance(out["currency"], str) and re.fullmatch(r"([A-Z]{3})?", out["currency"]), "invalid_currency")
    v = out["insight_currencies"]
    need(isinstance(v, list) and len(v) <= LIST_MAX and all(isinstance(x, str) and re.fullmatch(r"[A-Z]{3}", x) for x in v), "invalid_currency")
    out["insight_currencies"] = list(dict.fromkeys(v))
    need(isinstance(out["default_due_time"], str) and re.fullmatch(r"([01]\d|2[0-3]):[0-5]\d", out["default_due_time"]), "invalid_time")
    need(out["default_priority"] in PRIORITIES, "invalid_priority")
    for k in ("types", "socials", "payment_methods"):
        v = out[k]
        need(isinstance(v, list) and len(v) <= LIST_MAX and all(isinstance(x, str) and len(x.strip()) <= 40 for x in v), "invalid_list")
        items = []
        for x in (x.strip() for x in v):
            if x and x.lower() not in [i.lower() for i in items]:  # drop blanks and case-insensitive duplicates
                items.append(x)
        out[k] = items
    v = out["shortcuts"]
    need(isinstance(v, dict) and set(v) <= set(DEFAULT_SETTINGS["shortcuts"]), "invalid_shortcuts")
    v = out["shortcuts"] = {**DEFAULT_SETTINGS["shortcuts"], **v}  # a partial file keeps the other keys
    need(all(isinstance(x, str) and SHORTCUT_RE.fullmatch(x) for x in v.values()) and len(set(v.values())) == len(v), "invalid_shortcuts")
    v = out["title_order"]
    need(isinstance(v, list) and all(isinstance(x, str) for x in v) and len(set(v)) == len(v) and "title" in v and all(x in TITLE_PARTS for x in v), "invalid_title_order")
    v = out["completed_limit"]
    need(type(v) is int and 1 <= v <= 500, "invalid_completed_limit")
    v = out["completed_auto_clear"]
    need(type(v) is int and 0 <= v <= 10000, "invalid_completed_limit")
    v = out["ready_priorities"]
    need(isinstance(v, list) and all(x in PRIORITIES for x in v), "invalid_priority")
    out["ready_priorities"] = [p for p in PRIORITIES if p in v]
    need(type(out["paid_ready"]) is bool, "invalid_paid_ready")
    need(type(out["animations"]) is bool, "invalid_animations")
    need(all(type(out[k]) is bool for k in ("agile", "todos_on_board", "emoji", "todo_done_last", "records_to_wip")), "invalid_bool")
    v = out["kind_colors"]
    need(isinstance(v, dict) and set(v) <= set(PARENT_KIND) and all(isinstance(x, str) and re.fullmatch(r"#[0-9a-fA-F]{6}", x) for x in v.values()), "invalid_color")
    out["kind_colors"] = {**DEFAULT_SETTINGS["kind_colors"], **{k: x.lower() for k, x in v.items()}}
    need(out["delete_children"] in DELETE_CHILDREN, "invalid_delete_children")
    need(out["project_order"] in ("due", "priority", "hand"), "invalid_project_order")
    v = out["payment_icons"]
    need(isinstance(v, dict) and all(isinstance(x, str) and len(x) <= ICON_MAX and ICON_RE.fullmatch(x) for x in v.values()), "invalid_icon")
    out["payment_icons"] = {k: x for k, x in v.items() if k in out["payment_methods"]}  # a removed method takes its icon with it
    v = out["upload_formats"]
    need(isinstance(v, list) and len(v) <= LIST_MAX and all(isinstance(x, str) and re.fullmatch(r"[a-z0-9]{1,10}", x.strip().lstrip(".").lower()) for x in v), "invalid_formats")
    out["upload_formats"] = list(dict.fromkeys(x.strip().lstrip(".").lower() for x in v))
    need(type(out["ref_boards_max"]) is int and 1 <= out["ref_boards_max"] <= LIST_MAX, "invalid_boards")
    need(type(out["wip_on_cards"]) is bool and type(out["confetti"]) is bool, "invalid_bool")
    need(out["confetti_size"] in ("small", "medium", "big"), "invalid_confetti_size")
    num = lambda v, lo, hi: type(v) in (int, float) and lo <= v <= hi and math.isfinite(v)
    v = out["work_days"]
    need(type(out["plan_check"]) is bool and out["plan_warn"] in ("late", "risk") and type(out["due_warn_days"]) is int and 0 <= out["due_warn_days"] <= 365
         and isinstance(v, list) and all(type(d) is int and 0 <= d <= 6 for d in v) and num(out["risk_hours"], 0, 1000)
         and num(out["day_hours"], 0.1, 24) and num(out["week_hours"], 0.1, 168), "invalid_due_settings")
    out["work_days"] = sorted(set(v))
    return out


def save_settings(s):
    out = clean_settings(s)
    tmp = SETTINGS_FILE.with_name(SETTINGS_FILE.name + ".tmp")
    tmp.write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding="utf-8")
    tmp.replace(SETTINGS_FILE)  # atomic: a reader never sees a half-written file
    return out


def ensure_settings_file():
    if not SETTINGS_FILE.exists():
        save_settings(load_settings())


def ensure_data_files():
    """First run (or a deleted file): create task_records/ with its photo folders, the empty csv files and settings.json."""
    for d in (FINISHED_DIR, IN_PROGRESS_DIR):
        (PHOTOS / d).mkdir(parents=True, exist_ok=True)
    if not all((RECORDS / n).exists() for n in ("active.csv", "completed.csv")):
        save_tasks(load_tasks())  # keeps whatever rows the file that does exist holds
    if not (RECORDS / "time_records.csv").exists():
        save_records([])
    ensure_settings_file()


def import_settings(data):
    """Apply a (possibly partial) settings file. Nothing is applied if any value is invalid."""
    if not isinstance(data, dict):
        raise ValueError("invalid_settings_file")
    known = {k: v for k, v in data.items() if k in DEFAULT_SETTINGS}
    save_settings({**load_settings(), **known})
    return {"applied": list(known), "ignored": [k for k in data if k not in DEFAULT_SETTINGS]}


def load_tasks():
    tasks = []
    for name in ("active.csv", "completed.csv"):
        p = RECORDS / name
        if p.exists():
            with p.open(newline="", encoding="utf-8-sig") as f:
                tasks += [{k: row.get(k) or "" for k in FIELDS} for row in csv.DictReader(f)]
    for t in tasks:
        t["kind"] = t["kind"] or "task"  # rows from before v3.0 are tasks
        if t["status"] == "Completed" and not t["completed_at"]:
            t["completed_at"] = t["created"]  # finished before v2.3, when the date wasn't kept: created is the best guess
    return tasks


def ensure_writable():
    """Raise before changing anything if a task file is locked (Windows locks a csv while Excel or a sync tool has it open)."""
    for name in ("active.csv", "completed.csv", "time_records.csv"):
        if (RECORDS / name).exists():
            (RECORDS / name).open("r+b").close()


def save_tasks(tasks):
    # Limitation: one file per kind, no size rollover; add active_2.csv splitting if files grow huge
    RECORDS.mkdir(parents=True, exist_ok=True)
    names = (("active.csv", False), ("completed.csv", True))
    for name, done in names:
        with (RECORDS / (name + ".tmp")).open("w", newline="", encoding="utf-8-sig") as f:
            w = csv.DictWriter(f, FIELDS, extrasaction="ignore")
            w.writeheader()
            w.writerows(t for t in tasks if (t["status"] == "Completed") == done)
    ensure_writable()  # replacing only one file would drop a task that moved between them
    for name, _ in names:
        (RECORDS / (name + ".tmp")).replace(RECORDS / name)  # atomic: a crash never leaves a half-written csv


def clean_task(data, old=None):
    t = {k: "" for k in FIELDS}
    t.update(old or {})
    for k in FIELDS:
        if k in data:
            t[k] = "" if data[k] is None else data[k] if isinstance(data[k], str) else json.dumps(data[k], ensure_ascii=False) \
                if k in ("client_socials", "boards") else str(data[k])
    if not t["title"].strip():
        raise ValueError("title_required")
    t["kind"] = t["kind"] or "task"
    if t["kind"] not in PARENT_KIND or old and t["kind"] != old["kind"]:  # an item can't change kind: its children would break
        raise ValueError("invalid_kind")
    if t["status"] not in STATUSES:  # a new task with no status chosen: its priority decides
        s = load_settings()
        t["status"] = "Ready" if (t["priority"] or s["default_priority"]) in s["ready_priorities"] else "Waitlist"
    t["estimate_min"] = parse_duration(data.get("estimate", format_duration(t["estimate_min"])))
    for k in ("price", "paid_amount"):
        if t[k].strip():
            try:
                ok = math.isfinite(float(t[k])) and float(t[k]) >= 0
            except ValueError:
                ok = False
            if not ok:
                raise ValueError("invalid_price")
    if "client_email" in data:  # only re-validate when changed, so a bad legacy value can't block other edits
        t["client_email"] = t["client_email"].strip()
        if t["client_email"] and not EMAIL_RE.fullmatch(t["client_email"]):
            raise ValueError("invalid_email")
    t["currency"] = t["currency"].strip().upper()
    if not re.fullmatch(r"([A-Z]{3})?", t["currency"]):
        raise ValueError("invalid_currency")
    t["paid"] = "1" if str(t["paid"]) in ("1", "true", "True") else ""
    t["payment_method"] = t["payment_method"].strip()[:40] if t["paid"] else ""
    t["crossed"] = "1" if str(t["crossed"]) in ("1", "true", "True") else ""
    t["cleared"] = "1" if str(t["cleared"]) in ("1", "true", "True") else ""
    t["pinned"] = "1" if str(t["pinned"]) in ("1", "true", "True") else ""
    if "timeline" in data:  # only re-validated when changed, like the email
        v = t["timeline"] = t["timeline"].strip()
        try:
            if v and not (re.fullmatch(r"\d{4}-\d\d(-\d\d)?", v) and datetime.strptime(v, "%Y-%m-%d" if len(v) == 10 else "%Y-%m")):
                raise ValueError
        except ValueError:
            raise ValueError("invalid_timeline")
    if "boards" in data:
        try:
            v = json.loads(t["boards"] or "[]")
        except ValueError:
            v = None
        if not (isinstance(v, list) and len(v) <= LIST_MAX and all(isinstance(x, str) for x in v)):
            raise ValueError("invalid_boards")
        t["boards"] = json.dumps([x.strip()[:40] for x in v], ensure_ascii=False)
    t["emoji"] = t["emoji"].strip()[:16]  # room for one emoji built from several characters (skin tone, joined emoji)
    if not t["id"]:
        t["id"], t["created"] = uuid.uuid4().hex[:8], datetime.now().isoformat(timespec="minutes")
        t["sort"] = str(int(datetime.now().timestamp() * 1000))  # new items go to the end; reorder() numbers from 0
    return t


def upsert(data):
    if not isinstance(data, dict):
        raise ValueError("invalid_task")
    tasks = load_tasks()
    old = next((t for t in tasks if t["id"] == data.get("id")), None)
    if data.get("id") and not old:  # ids are made here: one from the page would land unescaped in the page's attributes
        raise ValueError("invalid_task")
    new = clean_task(data, old)
    ensure_writable()  # before photos get renamed, so a locked file can't leave them out of step with the csv
    if new["parent"] and not any(t["id"] == new["parent"] and t["kind"] == PARENT_KIND[new["kind"]] for t in tasks):
        raise ValueError("invalid_parent")
    if (new["paid"] and not (old and old["paid"]) and new["status"] == "Waitlist" and "status" not in data
            and not new["snoozed_from"] and load_settings()["paid_ready"]):  # Waitlist picked by hand, or a snooze, still wins
        new["status"] = "Ready"
    if "snoozed_until" in data:
        if new["snoozed_until"] and not new["snoozed_from"]:  # snoozing parks the task in Waitlist; re-snoozing keeps the first status
            new["snoozed_from"], new["status"] = new["status"], "Waitlist"
        elif not new["snoozed_until"] and new["snoozed_from"]:  # cancelled: back where it was
            new["status"], new["snoozed_from"] = new["snoozed_from"], ""
    elif "status" in data and new["snoozed_from"]:  # moved by hand while snoozed: that ends the snooze
        new["snoozed_until"] = new["snoozed_from"] = ""
    if new["status"] != "Completed":
        new["completed_at"] = new["crossed"] = new["cleared"] = ""  # crossed out = finished as dropped; reopening clears it
    elif not old or old["status"] != "Completed":
        new["completed_at"] = datetime.now().isoformat(timespec="minutes")
    for rel in set(photo_list(old)) - set(photo_list(new)):  # photos removed from the task
        discard_photo(rel)
    organize_photos(new)
    tasks = [t for t in tasks if t["id"] != new["id"]] + [new]
    if not old or old["status"] != new["status"] or old["parent"] != new["parent"]:  # dragged under a new parent counts too
        pull_parents(tasks, new)
    save_tasks(tasks)
    return new


def clear_completed(keep=0):
    """Hide finished items from the board's Completed column (they stay in the csv); keep = how many of the latest to leave."""
    tasks = load_tasks()
    done = sorted((t for t in tasks if t["status"] == "Completed" and not t["cleared"]), key=lambda t: t["completed_at"], reverse=True)[keep:]
    if not done:
        return 0
    ensure_writable()
    for t in done:
        t["cleared"] = "1"
    save_tasks(tasks)
    return len(done)


def pull_parents(tasks, child):
    """A child moved to Ready or WIP takes its parent (and that one's parent) along. Parents never move back, and a finished child moves nothing."""
    rank = {"Waitlist": 0, "Ready": 1, "WIP": 2, "Completed": 3}
    while child["status"] in ("Ready", "WIP"):
        p = next((t for t in tasks if child["parent"] and t["id"] == child["parent"]), None)
        if not p or rank[p["status"]] >= rank[child["status"]]:
            return
        p["status"], p["snoozed_until"], p["snoozed_from"] = child["status"], "", ""  # like a move by hand, this ends a snooze
        child = p


def reorder(ids):
    """Hand-made order (dragged todos): each listed item gets its position as its sort key."""
    if not isinstance(ids, list) or len(ids) > 1000 or not all(isinstance(i, str) for i in ids):
        raise ValueError("invalid_order")
    pos = {i: n for n, i in enumerate(ids)}
    tasks = load_tasks()
    for t in tasks:
        if t["id"] in pos:
            t["sort"] = str(pos[t["id"]])
    save_tasks(tasks)


def delete_task(tid, children="keep"):
    """children="delete" also deletes everything inside the item; "keep" leaves its direct children without a parent."""
    ensure_writable()  # before any photo is deleted
    tasks, ids = load_tasks(), {tid}
    while children == "delete" and (more := {t["id"] for t in tasks if t["parent"] in ids} - ids):
        ids |= more
    for t in tasks:
        if t["id"] in ids:
            for rel in photo_list(t):  # finished or not, a deleted task takes its photos with it
                discard_photo(rel)
        elif t["parent"] in ids:
            t["parent"] = ""
    drop_records(lambda r: r["item"] in ids)  # and its time records
    save_tasks([t for t in tasks if t["id"] not in ids])


def wake_snoozed():
    """Tasks whose snooze has ended go back to the status they had before it."""
    tasks, now = load_tasks(), datetime.now().isoformat(timespec="minutes")  # snoozed_until is local time, like now()
    woke = [t for t in tasks if t["snoozed_from"] and t["snoozed_until"] <= now]
    if woke:
        ensure_writable()  # before photos move back to the finished folder
    for t in woke:
        t["status"], t["snoozed_from"], t["snoozed_until"] = t["snoozed_from"], "", ""
        if t["status"] == "Completed":
            t["completed_at"] = now
        organize_photos(t)  # it may be returning to Completed
    if woke:
        save_tasks(tasks)


def log_passed_plans():
    """Planned blocks whose end has passed become time spent, as if logged by hand."""
    recs, now = load_records(), now_s()
    done = [r for r in recs if r["plan"] and r["end"] <= now]
    if not done:
        return
    ensure_writable()
    for r in done:
        r["plan"] = ""
    save_records(recs)
    for item in {r["item"] for r in done}:
        to_wip(item)
    GSYNC.set()  # the Google event changes from planned to spent


def now_s():
    return datetime.now().isoformat(timespec="seconds")


def stamp(v):
    """A local time from the page ('2026-12-01T10:30') in the stored form '2026-12-01T10:30:00'."""
    try:
        d = datetime.fromisoformat(v)
    except (TypeError, ValueError):
        raise ValueError("invalid_time_record")
    if d.tzinfo:  # stored times are local and compared as text: an offset would break that
        raise ValueError("invalid_time_record")
    return d.isoformat(timespec="seconds")


def load_records():
    p = RECORDS / "time_records.csv"
    if not p.exists():
        return []
    with p.open(newline="", encoding="utf-8-sig") as f:
        return [{k: row.get(k) or "" for k in TIME_FIELDS} for row in csv.DictReader(f)]


def save_records(recs):
    RECORDS.mkdir(parents=True, exist_ok=True)
    tmp = RECORDS / "time_records.csv.tmp"
    with tmp.open("w", newline="", encoding="utf-8-sig") as f:
        w = csv.DictWriter(f, TIME_FIELDS)
        w.writeheader()
        w.writerows(recs)
    tmp.replace(RECORDS / "time_records.csv")


def drop_records(gone):
    """Delete the records gone(r) picks; their Google events are deleted at the next sync."""
    recs = load_records()
    out = [r for r in recs if gone(r)]
    if not out:
        return
    g = gload()
    cal = g.get("calendar_id") or "primary"
    if any(r["gcal_id"] for r in out):
        g["trash"] = g.get("trash", []) + [[cal, r["gcal_id"]] for r in out if r["gcal_id"]]
        gsave(g)
    save_records([r for r in recs if not gone(r)])


def to_wip(item):
    """Time spent on an item starts it: from Waitlist or Ready it goes to WIP, like a move by hand (ends a snooze, takes its parents along)."""
    t = next((t for t in load_tasks() if t["id"] == item), None)
    if t and t["status"] in ("Waitlist", "Ready") and load_settings()["records_to_wip"]:
        upsert({"id": item, "status": "WIP"})


def save_record(data):
    """Add or change a time record from the Calendar page. A record that starts after now is planned work."""
    if not isinstance(data, dict):
        raise ValueError("invalid_time_record")
    recs = load_records()
    old = next((r for r in recs if data.get("id") and r["id"] == data["id"]), None)
    if data.get("id") and not old:
        raise ValueError("invalid_time_record")
    r = {**(old or dict.fromkeys(TIME_FIELDS, "")), **{k: "" if data[k] is None else str(data[k]) for k in ("item", "start", "end", "note", "remind") if k in data}}
    if not any(t["id"] == r["item"] for t in load_tasks()):
        raise ValueError("invalid_item")
    r["start"] = stamp(r["start"])
    if r["end"] or not old or old["end"]:  # only the running stopwatch has no end
        r["end"] = stamp(r["end"])
        if r["end"] <= r["start"]:
            raise ValueError("invalid_time_record")
    r["note"] = r["note"].strip()[:500]
    if r["remind"] not in ("", "off") and not (r["remind"].isdigit() and int(r["remind"]) <= 40320):  # Google allows up to 4 weeks
        raise ValueError("invalid_time_record")
    if not old or old["start"] != r["start"]:  # a planned block whose end passes is logged by log_passed_plans
        r["plan"] = "1" if r["start"] > now_s() else ""
    r["id"] = r["id"] or uuid.uuid4().hex[:8]
    ensure_writable()
    save_records([x for x in recs if x["id"] != r["id"]] + [r])
    if not r["plan"] and (not old or old["plan"] or old["item"] != r["item"]):
        to_wip(r["item"])
    return r


def timer(item):
    """Start the stopwatch on an item, stopping the one that runs; item "" only stops it."""
    recs, now = load_records(), now_s()
    if item and not any(t["id"] == item for t in load_tasks()):
        raise ValueError("invalid_item")
    for r in recs:
        if not r["end"]:
            r["end"] = max(now, r["start"])
    recs = [r for r in recs if r["end"] != r["start"]]  # started and stopped within a second: nothing to keep
    if item:
        recs.append({**dict.fromkeys(TIME_FIELDS, ""), "id": uuid.uuid4().hex[:8], "item": item, "start": now})
    ensure_writable()
    save_records(recs)
    if item:
        to_wip(item)


def record_view(r):
    return {k: r[k] for k in ("id", "item", "start", "end", "plan", "note", "remind")}


# ---------- Google Calendar: finished time records and planned blocks are copied there and kept up to date ----------
# Google's own events are only read for the Calendar page (google_events), never copied into PupQueue's records
GOOGLE_AUTH = "https://accounts.google.com/o/oauth2/v2/auth"
GOOGLE_TOKEN = "https://oauth2.googleapis.com/token"
GOOGLE_REVOKE = "https://oauth2.googleapis.com/revoke"
GOOGLE_API = "https://www.googleapis.com/calendar/v3"
GOOGLE_SCOPE = "https://www.googleapis.com/auth/calendar.events"  # events only: PupQueue can't read or change calendar settings
GOOGLE_STATE = {}  # sign-in in progress: state -> PKCE verifier; in memory, so a restart only means clicking Connect again
GSYNC = threading.Event()  # set = something changed, the sync thread should push it


def gload():
    """task_records/google.json: the user's own OAuth client and sign-in. Private: never sent to the page."""
    try:
        g = json.loads((RECORDS / "google.json").read_text(encoding="utf-8"))
        return g if isinstance(g, dict) else {}
    except (OSError, ValueError):
        return {}


def gsave(g):
    RECORDS.mkdir(parents=True, exist_ok=True)
    tmp = RECORDS / "google.json.tmp"
    tmp.write_text(json.dumps(g, indent=2), encoding="utf-8")
    tmp.replace(RECORDS / "google.json")


def google_status():
    g = gload()
    return {"client_id": g.get("client_id", ""), "has_secret": bool(g.get("client_secret")), "calendar_id": g.get("calendar_id") or "primary",
            "connected": bool(g.get("refresh_token")), "error": g.get("error", ""), "detail": g.get("detail", ""), "synced": g.get("synced", "")}


def google_config(data):
    """Save the OAuth client and calendar from Settings. A blank secret keeps the saved one."""
    if not isinstance(data, dict):
        raise ValueError("invalid_google")
    v = {k: data.get(k) or "" for k in ("client_id", "client_secret", "calendar_id")}
    if not all(isinstance(x, str) and re.fullmatch(r"\S{0,300}", x.strip()) for x in v.values()):
        raise ValueError("invalid_google")
    v = {k: x.strip() for k, x in v.items()}
    g = gload()
    if v["client_id"] != g.get("client_id", ""):  # another client: the old sign-in doesn't fit it
        for k in ("refresh_token", "access_token", "expires"):
            g.pop(k, None)
        g["client_id"] = v["client_id"]
    if v["client_secret"]:
        g["client_secret"] = v["client_secret"]
    old, cal = g.get("calendar_id") or "primary", v["calendar_id"] or "primary"
    if cal != old:  # events move: delete them from the old calendar, create them again in the new one
        recs = load_records()
        g["trash"] = g.get("trash", []) + [[old, r["gcal_id"]] for r in recs if r["gcal_id"]]
        for r in recs:
            r["gcal_id"] = r["gcal_hash"] = ""
        save_records(recs)
        g["calendar_id"] = cal
    gsave(g)


def google_call(method, url, token=None, body=None, form=None):
    data = urlencode(form).encode() if form else json.dumps(body).encode() if body is not None else None
    h = {"Content-Type": "application/x-www-form-urlencoded" if form else "application/json"}
    if token:
        h["Authorization"] = "Bearer " + token
    with urllib.request.urlopen(urllib.request.Request(url if url.startswith("https:") else GOOGLE_API + url, data, h, method=method), timeout=20) as r:
        raw = r.read()
    return json.loads(raw) if raw else {}


def google_auth_url(port):
    """Google's sign-in page; it sends the browser back to /oauth/google on this computer (loopback flow with PKCE)."""
    g = gload()
    if not (g.get("client_id") and g.get("client_secret")):
        return None
    state, verifier = secrets.token_urlsafe(16), secrets.token_urlsafe(48)
    if len(GOOGLE_STATE) > 20:  # abandoned sign-ins
        GOOGLE_STATE.clear()
    GOOGLE_STATE[state] = verifier
    challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).rstrip(b"=").decode()
    return GOOGLE_AUTH + "?" + urlencode({"client_id": g["client_id"], "redirect_uri": f"http://127.0.0.1:{port}/oauth/google", "response_type": "code",
                                          "scope": GOOGLE_SCOPE, "access_type": "offline", "prompt": "consent", "state": state,
                                          "code_challenge": challenge, "code_challenge_method": "S256"})


def google_finish(query, port):
    """Google sent the browser back: trade the code for a refresh token. Runs outside DATA_LOCK (network)."""
    q = {k: v[0] for k, v in parse_qs(query).items()}
    verifier = GOOGLE_STATE.pop(q.get("state", ""), None)
    with DATA_LOCK:
        g = gload()
    err, detail, tok = "", "", {}
    if not verifier:  # not a sign-in we started (or the server restarted meanwhile)
        err = "google_state"
    elif q.get("error") or not q.get("code"):
        err = "google_denied"
    else:
        try:
            tok = google_call("POST", GOOGLE_TOKEN, form={"code": q["code"], "client_id": g.get("client_id", ""), "client_secret": g.get("client_secret", ""),
                                                          "redirect_uri": f"http://127.0.0.1:{port}/oauth/google", "grant_type": "authorization_code",
                                                          "code_verifier": verifier})
        except urllib.error.HTTPError as e:
            err, detail = "google_failed", f"HTTP {e.code}"
        except (OSError, ValueError):
            err = "google_offline"
    with DATA_LOCK:
        g = gload()
        if tok.get("refresh_token") and tok.get("access_token"):
            g.update(refresh_token=tok["refresh_token"], access_token=tok["access_token"], expires=time.time() + tok.get("expires_in", 3600))
        elif not err:
            err = "google_failed"
        g["error"], g["detail"] = err, detail
        gsave(g)
    GSYNC.set()


def google_disconnect():
    g = gload()
    tok = g.pop("refresh_token", None)
    for k in ("access_token", "expires", "error", "detail"):
        g.pop(k, None)
    gsave(g)  # event ids stay: connecting the same account again updates the same events
    if tok:
        def revoke():
            try:
                google_call("POST", GOOGLE_REVOKE, form={"token": tok})
            except OSError:  # offline: the token is forgotten here anyway, and can be removed at myaccount.google.com
                pass
        threading.Thread(target=revoke, daemon=True).start()


def aware(s):
    return datetime.fromisoformat(s).astimezone().isoformat()  # Google needs the offset; astimezone() picks the local one for that date (DST)


def pay_state(t):
    """Like payState in common.js: any amount below the price is a part payment; no amount noted counts as fully paid."""
    def num(v):
        try:
            return float(v)
        except (TypeError, ValueError):
            return None
    a, p = num(t["paid_amount"]), num(t["price"])
    return "no" if not t["paid"] or a == 0 else "partial" if a is not None and p is not None and a < p else "yes"


def full_title(t, words, s):
    """The title as the pages show it (fullTitle in common.js), so the Google event reads the same."""
    try:
        socials = [x for x in json.loads(t["client_socials"] or "[]") if isinstance(x, dict)]
    except ValueError:
        socials = []
    pay = pay_state(t)
    parts = {"type": t["type"], "social": "/".join(dict.fromkeys(str(x.get("net", "")) for x in socials if x.get("net"))), "title": t["title"],
             "price": t["price"] and t["price"] + (t["currency"] or s["currency"] or words.get("default_currency") or "USD"),
             "paid": pay != "no" and words.get(pay, pay)}
    return " - ".join(parts[k] for k in s["title_order"] if parts.get(k)), socials


def gcal_jobs(recs, tasks, words, cal, s=DEFAULT_SETTINGS):
    """Records Google doesn't have as they are now: (record id, calendar, event id or "", event body, hash). The running stopwatch waits until it stops."""
    by, jobs = {t["id"]: t for t in tasks}, []
    for r in recs:
        t = by.get(r["item"])
        if not r["end"] or not t:
            continue
        path, p = [], by.get(t["parent"])
        while p:
            path.insert(0, p["title"])
            p = by.get(p["parent"])
        w = lambda k: words.get(k, k)
        info = [" · ".join(x for x in (w(f"kind_{t['kind']}"), w(t["status"]), t["priority"] and f"{w('priority')}: {w(t['priority'])}",
                                       t["due"] and f"{w('due_short')}: {t['due'][:16].replace('T', ' ')}") if x)]
        title, socials = full_title(t, words, s)
        if t["price"] or t["paid"]:
            pay = pay_state(t)
            info.append(" · ".join(x for x in (t["price"] and f"{w('price')}: {t['price']} {t['currency'] or s['currency'] or w('default_currency')}",
                                               w(pay) + (f" ({t['payment_method']})" if pay != "no" and t["payment_method"] else "")) if x))
        info += [f"{w(k)}: {t[k]}" for k in ("client_name", "client_email") if t[k]]
        info += [f"{x.get('net', '')}: {x.get('handle', '')}" for x in socials if x.get("handle")]
        info += [f"{w(k)}: {t[k]}" for k in ("type", "notes") if t[k]]
        body = {"summary": f"{t['emoji']} {title}".strip(), "status": "confirmed",  # confirmed: brings back an event deleted in Google
                "description": "\n".join(x for x in (words["gcal_planned" if r["plan"] else "gcal_spent"], " › ".join(path), r["note"]) if x) + "\n\n" + "\n".join(info),
                "start": {"dateTime": aware(r["start"])}, "end": {"dateTime": aware(r["end"])},
                "extendedProperties": {"private": {"pupqueue": r["id"]}}}
        if r["plan"] and r["remind"]:  # Google reminds; PupQueue itself doesn't
            body["reminders"] = {"useDefault": False, "overrides": [] if r["remind"] == "off" else [{"method": "popup", "minutes": int(r["remind"])}]}
        h = hashlib.sha1(json.dumps(body, sort_keys=True).encode()).hexdigest()[:16]
        if h != r["gcal_hash"] or not r["gcal_id"]:
            jobs.append((r["id"], cal, r["gcal_id"], body, h))
    return jobs


def google_token(g):
    if g.get("access_token") and g.get("expires", 0) > time.time() + 60:
        return g["access_token"]
    try:
        t = google_call("POST", GOOGLE_TOKEN, form={"client_id": g.get("client_id", ""), "client_secret": g.get("client_secret", ""),
                                                    "refresh_token": g["refresh_token"], "grant_type": "refresh_token"})
    except urllib.error.HTTPError as e:
        if e.code in (400, 401):  # revoked, or expired (an app left in Testing mode is signed out after 7 days)
            raise ValueError("google_reconnect")
        raise
    with DATA_LOCK:
        g2 = gload()
        g2["access_token"], g2["expires"] = t["access_token"], time.time() + t.get("expires_in", 3600)
        gsave(g2)
    return t["access_token"]


def google_events(start, end):
    """The linked calendar's events between two local times, for the Calendar page; PupQueue's own events are left out (they are records already)."""
    try:
        start, end = aware(start), aware(end)
    except (TypeError, ValueError):
        raise ValueError("invalid_request")
    with DATA_LOCK:
        g = gload()
    if not g.get("refresh_token"):
        return []
    cal = quote(g.get("calendar_id") or "primary", safe="")
    # Limitation: one page of up to 2500 events, plenty for the week or day shown; follow nextPageToken if a longer range is ever asked for
    res = google_call("GET", f"/calendars/{cal}/events?" + urlencode({"timeMin": start, "timeMax": end, "singleEvents": "true", "orderBy": "startTime", "maxResults": 2500}), google_token(g))
    return [{"title": e.get("summary", ""), "start": e["start"].get("dateTime") or e["start"]["date"], "end": e["end"].get("dateTime") or e["end"]["date"],
             "all_day": "date" in e["start"], "link": e.get("htmlLink", "") if e.get("htmlLink", "").startswith("https://") else ""}
            for e in res.get("items", []) if e.get("status") != "cancelled" and not e.get("extendedProperties", {}).get("private", {}).get("pupqueue")]


def google_sync():
    """Push new and changed records, delete removed ones. Network calls run outside DATA_LOCK so the page never waits on Google."""
    with DATA_LOCK:
        g = gload()
        if not g.get("refresh_token"):
            return
        s = load_settings()
        words = json.loads((BUNDLE / "locales" / f"{s['language']}.json").read_text(encoding="utf-8"))
        if s["agile"]:
            words.update({f"kind_{k}": words[f"kind_{k}_agile"] for k in PARENT_KIND})
        jobs, trash = gcal_jobs(load_records(), load_tasks(), words, g.get("calendar_id") or "primary", s), g.get("trash", [])
    if not jobs and not trash:
        return
    done, gone, err, detail = {}, [], "", ""
    try:
        token = google_token(g)
        for cal, ev in trash:
            try:
                google_call("DELETE", f"/calendars/{quote(cal, safe='')}/events/{quote(ev, safe='')}", token)
            except urllib.error.HTTPError as e:
                if e.code not in (404, 410):  # already gone counts as done
                    raise
            gone.append([cal, ev])
        for rid, cal, ev, body, h in jobs:
            path = f"/calendars/{quote(cal, safe='')}/events"
            if ev:
                try:
                    google_call("PATCH", f"{path}/{quote(ev, safe='')}", token, body)
                except urllib.error.HTTPError as e:
                    if e.code not in (404, 410):
                        raise
                    ev = ""  # gone for good (or another account): create it again
            if not ev:
                ev = "pq" + rid  # our own id (Google allows 0-9 and a-v): if the reply is lost, the retry finds the event instead of making a second one
                try:
                    google_call("POST", path, token, {**body, "id": ev})
                except urllib.error.HTTPError as e:
                    if e.code != 409:  # 409 = it exists already (created before, or deleted in Google): update it instead
                        raise
                    google_call("PATCH", f"{path}/{ev}", token, body)
            done[rid] = (cal, ev, h)
    except urllib.error.HTTPError as e:
        err, detail = "google_failed", f"HTTP {e.code}: {e.read()[:200].decode(errors='replace')}"
    except (OSError, ValueError, KeyError) as e:  # URLError is an OSError: offline or timed out
        err = str(e) if str(e) == "google_reconnect" else "google_offline"
    with DATA_LOCK:  # whatever got through is kept, also after an error; the rest is tried at the next sync
        recs = load_records()
        ids = {r["id"] for r in recs}
        for r in recs:
            if r["id"] in done:
                r["gcal_id"], r["gcal_hash"] = done[r["id"]][1:]
        if done:
            save_records(recs)
        g = gload()
        g["trash"] = [x for x in g.get("trash", []) if x not in gone] + [[c, ev] for rid, (c, ev, _) in done.items() if rid not in ids]  # deleted meanwhile
        g["error"], g["detail"] = err, detail
        if not err:
            g["synced"] = now_s()
        if err == "google_reconnect":
            g.pop("refresh_token", None)
        gsave(g)


def watch_tabs(srv):
    """Stop the server once no PupQueue page has been open for EMPTY_GRACE_S, so closing the browser doesn't leave it running."""
    # Limitation: a tab the browser puts to sleep stops pinging, so the server stops under it; reopen PupQueue to continue
    empty = None
    while True:
        time.sleep(1)
        now = time.time()
        for k, seen in list(TABS.items()):
            if now - seen > TAB_GONE_S:
                TABS.pop(k, None)
        empty = None if TABS else empty or now
        if empty and now - empty >= EMPTY_GRACE_S:
            print("All PupQueue pages are closed, stopping.")
            return srv.shutdown()


def google_loop():
    while True:
        GSYNC.wait(600)  # after every change, and every 10 minutes so a failed push is tried again
        GSYNC.clear()
        try:
            google_sync()
        except Exception as e:  # a bug here must not end syncing for the rest of the session
            print("Google Calendar sync failed:", repr(e))


def view(t):
    return {**t, "estimate": format_duration(t["estimate_min"])}


class Handler(BaseHTTPRequestHandler):
    def _send(self, code, body, ctype="application/json", headers=None):
        if not isinstance(body, bytes):
            body = json.dumps(body, ensure_ascii=False).encode()
        if ctype.startswith("text/") or ctype == "application/json":
            ctype += "; charset=utf-8"
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        for k, v in (headers or {}).items():
            self.send_header(k, v)
        self.end_headers()
        self.wfile.write(body)

    def _body(self):
        return self.rfile.read(max(0, int(self.headers.get("Content-Length", 0))))  # read(-1) waits for EOF, freezing every save behind DATA_LOCK

    def _file(self, path, ctype=None):
        if path.is_file():
            self._send(200, path.read_bytes(), ctype or mimetypes.guess_type(path.name)[0] or "application/octet-stream")
        else:
            self._send(404, {"error": "not found"})

    def _trusted(self):
        """Refuse other websites: a foreign Host is DNS rebinding (reading our data), a foreign Origin a cross-site write."""
        own = {f"127.0.0.1:{self.server.server_port}", f"localhost:{self.server.server_port}"}
        origin = self.headers.get("Origin")
        return self.headers.get("Host") in own and (origin is None or origin.removeprefix("http://") in own)

    def _guard(self, handle):
        if not self._trusted():
            return self._send(403, {"error": "forbidden"})
        try:
            handle()
        except OSError:  # a task file locked by another program: say so instead of dropping the connection
            self._send(500, {"error": "file_locked"})

    def do_GET(self):
        self._guard(self._get)

    def _get(self):
        p = self.path.split("?")[0]
        if p in ("/api/google/connect", "/oauth/google") and self.headers.get("Sec-Fetch-Dest", "document") != "document":
            return self._send(403, {"error": "forbidden"})  # only a real visit: another site's <img> could otherwise cancel a sign-in
        if p in PAGES:
            self._file(BUNDLE / "static" / f"{PAGES[p]}.html", "text/html")
        elif p in ASSETS:
            self._file(BUNDLE / "static" / p[1:], ASSETS[p])
        elif p == "/logo.png":
            self._file(BUNDLE / "static" / "logo.png", "image/png")
        elif p == "/api/state":
            with DATA_LOCK:  # build under the lock, send outside it so a slow browser can't stall saves
                wake_snoozed()
                if load_settings()["completed_auto_clear"]:
                    clear_completed(load_settings()["completed_auto_clear"])
                log_passed_plans()
                fin = finished_photos()
                state = {"tasks": [view(t) for t in load_tasks()], "settings": load_settings(),
                         "records": [record_view(r) for r in load_records()], "google": google_status(),
                         "statuses": STATUSES, "version": VERSION, "settings_file": str(SETTINGS_FILE.resolve()),
                         "finished_photos": {"count": len(fin), "bytes": sum(f.stat().st_size for f in fin)}, "author": AUTHOR, "year": YEAR,
                         "languages": {f.stem: json.loads(f.read_text(encoding="utf-8"))["name"]
                                       for f in sorted((BUNDLE / "locales").glob("*.json"))}}
            self._send(200, state)
        elif p == "/api/settings/file":
            with DATA_LOCK:
                ensure_settings_file()
                data = SETTINGS_FILE.read_bytes()
            self._send(200, data, "application/json",
                       {"Content-Disposition": 'attachment; filename="pupqueue-settings.json"'})
        elif p == "/api/google/connect":
            with DATA_LOCK:
                url = google_auth_url(self.server.server_port)
            self._send(302, b"", headers={"Location": url}) if url else self._send(400, {"error": "invalid_google"})
        elif p == "/api/google/events":
            q = {k: v[0] for k, v in parse_qs(urlsplit(self.path).query).items()}
            try:
                self._send(200, google_events(q.get("from"), q.get("to")))
            except urllib.error.HTTPError:
                self._send(502, {"error": "google_failed"})
            except ValueError as e:  # a bad range, or Google signed PupQueue out (the next sync shows it in Settings too)
                self._send(400, {"error": str(e) if str(e) == "google_reconnect" else "invalid_request"})
            except (OSError, KeyError):  # offline: the page just shows PupQueue's own records
                self._send(502, {"error": "google_offline"})
        elif p == "/oauth/google":
            google_finish(urlsplit(self.path).query, self.server.server_port)
            self._send(302, b"", headers={"Location": "/settings#calendars:set-google"})
        elif m := re.fullmatch(r"/locales/([a-z\-]+)\.json", p):
            self._file(BUNDLE / "locales" / f"{m[1]}.json", "application/json")
        elif p.startswith("/photos/"):
            with DATA_LOCK:  # a save renaming this photo waits for the read (Windows can't rename an open file)
                f = photo_file("photos/" + unquote(p[8:]))  # resolves inside photos/ only: blocks path traversal
                data = f.read_bytes() if f else None
            ctype = mimetypes.guess_type(f.name)[0] if f else None
            if ctype not in INLINE_TYPES and not str(ctype).startswith(("image/", "audio/", "video/")) or ctype == "image/svg+xml":
                ctype = "application/octet-stream"  # html, svg and the like would run their scripts on PupQueue's own address: download them instead
            self._send(200, data, ctype, {"X-Content-Type-Options": "nosniff"}) if f else self._send(404, {"error": "not found"})
        else:
            self._send(404, {"error": "not found"})

    def do_POST(self):
        if self.path in ("/api/ping", "/api/bye"):  # page heartbeat: touches no data, so no lock and no calendar sync
            if not self._trusted():  # another site could keep the server running after its pages close
                return self._send(403, {"error": "forbidden"})
            tab = self._body().decode(errors="replace")
            if re.fullmatch(r"[0-9a-z]{1,16}", tab):
                TABS.pop("_start", None)
                if self.path == "/api/ping":
                    TABS[tab] = time.time()
                else:
                    TABS.pop(tab, None)
            return self._send(200, {"ok": True})
        with DATA_LOCK:
            self._guard(self._post)
        GSYNC.set()  # any change may concern a synced event (a renamed item, a moved record)

    def do_DELETE(self):
        with DATA_LOCK:
            self._guard(self._delete)
        GSYNC.set()

    def _post(self):
        try:
            if self.path == "/api/tasks":
                self._send(200, view(upsert(json.loads(self._body()))))
            elif self.path == "/api/tasks/order":
                body = json.loads(self._body())
                reorder(body.get("ids") if isinstance(body, dict) else None)
                self._send(200, {"ok": True})
            elif self.path == "/api/settings":
                body = json.loads(self._body())
                if not isinstance(body, dict):
                    raise ValueError("invalid_settings_file")
                save_settings({**load_settings(), **body})
                self._send(200, load_settings())
            elif self.path == "/api/settings/import":
                raw = self._body()
                if len(raw) > SETTINGS_FILE_MAX:
                    raise ValueError("file_too_big")
                try:
                    data = json.loads(raw.decode("utf-8-sig"))
                except ValueError:
                    raise ValueError("invalid_settings_file")
                self._send(200, {**import_settings(data), "settings": load_settings()})
            elif self.path == "/api/records":
                self._send(200, record_view(save_record(json.loads(self._body()))))
            elif self.path == "/api/timer":
                body = json.loads(self._body())
                item = body.get("item") if isinstance(body, dict) else None
                if not isinstance(item, str):
                    raise ValueError("invalid_item")
                timer(item)
                self._send(200, {"ok": True})
            elif self.path == "/api/google":
                google_config(json.loads(self._body()))
                self._send(200, google_status())
            elif self.path == "/api/google/disconnect":
                google_disconnect()
                self._send(200, google_status())
            elif self.path == "/api/google/sync":
                self._send(200, google_status())  # do_POST wakes the sync thread
            elif self.path == "/api/completed/clear":
                self._send(200, {"cleared": clear_completed()})
            elif self.path == "/api/photos/clear-finished":
                self._send(200, clear_finished_photos())
            elif self.path == "/api/photos/open":
                f = photo_file(json.loads(self._body())["path"])
                if not f:
                    raise ValueError("not_found")
                if f.suffix.lstrip(".").lower() in RUNNABLE:
                    raise ValueError("runnable_file")
                try:
                    open_file(f)
                except OSError:  # no app for this kind of file
                    raise ValueError("open_failed")
                self._send(200, {"ok": True})
            elif self.path == "/api/upload":
                # the browser sends the name percent-encoded: HTTP headers can't carry raw non-ASCII (e.g. Chinese) names
                ext = Path(unquote(self.headers.get("X-Filename", ""))).suffix.lstrip(".").lower()
                formats = load_settings()["upload_formats"]
                if not re.fullmatch(r"[a-z0-9]{0,10}", ext) or formats and ext not in formats:
                    raise ValueError("unsupported_format")
                if int(self.headers.get("Content-Length", 0)) > PHOTO_MAX:  # checked before reading: a huge file would fill memory and hold up every save
                    raise ValueError("file_too_big")
                (PHOTOS / IN_PROGRESS_DIR).mkdir(parents=True, exist_ok=True)
                name = uuid.uuid4().hex[:10] + (f".{ext}" if ext else "")
                (PHOTOS / IN_PROGRESS_DIR / name).write_bytes(self._body())
                self._send(200, {"path": f"{RECORDS.name}/photos/{IN_PROGRESS_DIR}/{name}"})
            else:
                self._send(404, {"error": "not found"})
        except (ValueError, KeyError) as e:
            self._send(400, {"error": str(e)})
        except (TypeError, AttributeError):  # a body of the wrong shape (a list, a number in a list of names): answer instead of dropping the connection
            self._send(400, {"error": "invalid_request"})

    def _delete(self):
        if m := re.fullmatch(r"/api/tasks/(\w+)(\?children=(delete|keep))?", self.path):
            delete_task(m[1], m[3] or "keep")
            self._send(200, {"ok": True})
        elif m := re.fullmatch(r"/api/records/(\w+)", self.path):
            drop_records(lambda r: r["id"] == m[1])
            self._send(200, {"ok": True})
        elif m := re.fullmatch(r"/api/photos/([^/]+)", self.path):
            delete_unsaved_photo(unquote(m[1]))
            self._send(200, {"ok": True})
        else:
            self._send(404, {"error": "not found"})

    def log_message(self, *a):
        pass


if __name__ == "__main__":
    migrate()
    ensure_data_files()
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8765
    ThreadingHTTPServer.allow_reuse_address = sys.platform != "win32"  # on Windows reuse lets a 2nd copy share the port and both write the CSVs
    try:
        srv = ThreadingHTTPServer(("127.0.0.1", port), Handler)  # localhost only: no auth
    except OSError:
        print(f"Port {port} is in use: PupQueue is probably already running, opening it.")
        webbrowser.open(f"http://127.0.0.1:{port}")
        sys.exit()
    port = srv.server_port  # port 0 means the system picked one
    threading.Thread(target=google_loop, daemon=True).start()
    threading.Thread(target=watch_tabs, args=(srv,), daemon=True).start()
    print(f"PupQueue v{VERSION} running at http://127.0.0.1:{port}  (stops when its pages are closed, or Ctrl+C)")
    # A redirected stdout on a non-Chinese code page can't encode the Chinese line; never crash startup on it.
    sys.stdout.reconfigure(errors="replace")
    print(r"""
                         _.-'''''''-._
     =========         .'      _      '.         =========
  =============       /       | |       \       =============
     ==========      |        | |        |      ==========
                     |        |_|        |
  =============       \        _        /       =============
     =========         '.     (_)     .'         =========
                         '-._______.-'
""")
    print("!" * 64
          + "\n!!  WARNING: DO NOT CLOSE THIS WINDOW.\n"
          "!!  Closing it shuts down the PupQueue server and the program stops working.\n"
          "!!  警告：请勿关闭此窗口！\n"
          "!!  关闭此窗口会自动关闭 PupQueue 服务器，程序将无法使用。\n"
          + "!" * 64 + "\n", flush=True)
    webbrowser.open(f"http://127.0.0.1:{port}")
    srv.serve_forever()
