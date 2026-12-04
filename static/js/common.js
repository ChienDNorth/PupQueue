const $ = (s, r = document) => r.querySelector(s),
  esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;"
  } [c]));
const pad = n => String(n).padStart(2, "0");
// each page is its own address; "/" opens the page used last
const view = document.body.dataset.view;
if (location.pathname == "/" && localStorage.view && localStorage.view != view)
  location.replace("/" + localStorage.view);
else localStorage.view = view;
// filters, search text and the open item are kept for this browser tab, so they stay when going to another page (JSON can't hold Infinity: an open-ended range)
const keep = (k, v) => sessionStorage[k] = JSON.stringify(v, (_, x) => x ===
  Infinity ? "Infinity" : x);
const kept = (k, d) => {
  try {
    return {
      ...d,
      ...JSON.parse(sessionStorage[k], (_, x) => x === "Infinity" ? Infinity :
        x)
    };
  } catch {
    return d
  };
};
let S, T, R, L = {},
  F = kept("F", {
    q: "",
    adv: false,
    prio: "all",
    price: null,
    paid: [],
    type: [],
    est: null,
    estSort: "",
    tl: [],
    tlSort: "",
    snoozed: false,
    done: false
  }),
  sel = JSON.parse(sessionStorage.sel || "null");
const t = k => L[k] ?? k;
const api = async (m, u, b, h = {}) => {
  const r = await fetch(u, {
    method: m,
    body: b === undefined ? undefined : (typeof b == "string" ||
      b instanceof Blob ? b : JSON.stringify(b)),
    headers: h
  });
  const j = await r.json();
  if (!r.ok) {
    const k = "err_" + j.error;
    throw new Error(t(k) != k ? t(k) : j.error);
  }
  return j;
};
let wakeTimer;
async function load() {
  S = await api("GET", "/api/state");
  T = S.tasks;
  R = S.records;
  const next = Math.min(...T.filter(snoozed).map(x => new Date(x
    .snoozed_until) - Date
.now())); // reload when the next snooze ends, so the task moves back
  clearTimeout(wakeTimer);
  if (isFinite(next)) wakeTimer = setTimeout(load, Math.min(next + 1000,
    864e5));
  localStorage.theme = document.documentElement.dataset.theme = S.settings
    .theme;
  document.documentElement.dataset.anim = S.settings.animations ? "on" :
  "off";
  L = await fetch(`/locales/${S.settings.language}.json`).then(r => r.json());
  document.documentElement.lang = S.settings.language;
  render();
}

/* ---------- helpers ---------- */
const CURS = ["USD", "CNY", "EUR", "GBP", "JPY", "KRW", "HKD", "TWD", "CAD",
  "AUD", "SGD"
];
const defCur = () => S.settings.currency || L.default_currency || "USD";
const cur = x => x.currency || defCur();
const A_ = "[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+";
const EMAIL_RE = new RegExp("^" + A_ + "(?:\\." + A_ +
  ")*@(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\\.)+[A-Za-z]{2,}$");
const UN = {
  min: 1,
  mins: 1,
  minute: 1,
  minutes: 1,
  m: 1,
  "分": 1,
  "分钟": 1,
  h: 60,
  hr: 60,
  hrs: 60,
  hour: 60,
  hours: 60,
  "时": 60,
  "小时": 60,
  d: 1440,
  day: 1440,
  days: 1440,
  "天": 1440,
  "日": 1440
};

function parseDur(s) {
  s = s.toLowerCase().replace(/[\s,]/g, "");
  if (!s) return "";
  const toks = [...s.matchAll(/(\d+(?:\.\d+)?)([^\d.]*)/g)];
  if (!toks.length || toks.map(m => m[0]).join("") != s) throw 0;
  let sum = 0;
  toks.forEach(([, n, u], i) => {
    if (Object.hasOwn(UN, u)) sum += n * UN[u];
    else if (u === "" && i == toks.length - 1) {
      if (!(i && UN[toks[i - 1][2]] == 1)) sum += +n;
    } else throw 0;
  }); // after minutes a bare number would be seconds: left out
  return Math.round(sum);
}
const secNote = s => {
  const k = [...s.toLowerCase().replace(/[\s,]/g, "").matchAll(
      /(\d+(?:\.\d+)?)([^\d.]*)/g)],
    a = k.at(-2),
    b = k.at(-1); // the warning for what parseDur left out
  return a && b[2] === "" && UN[a[2]] == 1 ? t("est_no_seconds").replace(
      "{n}", b[1]).replace("{u}", a[2]).replace("{h}", `${a[1]}h${b[1]}min`) :
    "";
};
const fmtDur = m => {
  if (m === "") return "";
  const d = Math.floor(m / 1440),
    h = Math.floor(m % 1440 / 60),
    n = m % 60;
  return (d ? d + "d" : "") + (h ? h + "h" : "") + (n ? n + "min" : "") ||
    "0min";
};
const loc = () => L.intl || S.settings.language;
const fmtT = (h, m) => L.hour12 ? `${h%12||12}:${pad(m)} ${t(h<12?"am":"pm")}` :
  `${pad(h)}:${pad(m)}`;
const fmtD = d => d.toLocaleDateString(loc(), {
  year: "numeric",
  month: "short",
  day: "numeric",
  weekday: "short"
});
const fmtDT = v => {
  if (!v) return "";
  const d = new Date(v);
  return isNaN(d) ? v : `${fmtD(d)} · ${fmtT(d.getHours(),d.getMinutes())}`;
};
const fmtBytes = b => b < 1024 ? b + " B" : b < 1048576 ? (b / 1024).toFixed(
  1) + " KB" : (b / 1048576).toFixed(1) + " MB";
const localISO = d =>
  `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
const safe = s => {
  try {
    return JSON.parse(s || "[]");
  } catch {
    return []
  };
};
const photosOf = (x, k = "photos") => x[k] ? x[k].split(/[;|]/).filter(Boolean) : []; // k = "wip_photos" for WIP images; "|" splits reference boards
// reference boards: [{name, photos}], always at least one; an empty name shows as "Reference board 2"
const boardsOf = x => {
  const segs = (x.photos || "").split("|"),
    names = safe(x.boards);
  return [...Array(Math.max(segs.length, names.length, 1))].map((_, i) => ({
    name: names[i] || "",
    photos: (segs[i] || "").split(";").filter(Boolean)
  }));
};
const bname = (b, i) => b.name || t("ref_board_n").replace("{n}", i + 1);
console.assert(JSON.stringify(boardsOf({photos: "a;b||c", boards: '["X"]'})) == '[{"name":"X","photos":["a","b"]},{"name":"","photos":[]},{"name":"","photos":["c"]}]' && boardsOf({}).length == 1, "boardsOf");
const purl = p => "/" + p.replace(/^task_records\//, "").split("/").map(
  encodeURIComponent).join(
"/"); // CSV address -> URL; names follow the task title: may hold spaces, # or non-ASCII
// a picture the browser can show, else a tile with the file's kind (pdf, txt, ...) and name
const isPic = p => /\.(png|jpe?g|gif|webp|bmp|avif|ico)$/i.test(p);
const pview = p => { const n = p.split("/").pop();
  return isPic(p) ? `<img src="${purl(p)}" alt="">` :
    `<span class="fileth" title="${esc(n)}"><b>${esc(n.includes(".")?n.split(".").pop():"file")}</b><small>${esc(n)}</small></span>`; };
// a file that isn't a picture opens in the computer's own app (Word, Acrobat, ...) instead of downloading
document.addEventListener("click", e => {
  const a = e.target.closest?.("[data-open]");
  if (!a) return;
  e.preventDefault();
  api("POST", "/api/photos/open", {path: a.dataset.open}).catch(err => flash(err.message, 1));
});
const accept = () => S.settings.upload_formats.map(f => "." + f).join(","); // "" = any file
const dropUpload = p => api("DELETE", "/api/photos/" + encodeURIComponent(p
  .split("/").pop())).catch(() => {}); // an upload no task references yet
// one after another; resolves to the stored addresses of the files that made it, and tells why the others didn't
async function uploadFiles(files, onErr) {
  const out = [];
  for (const file of files) {
    try {
      out.push((await api("POST", "/api/upload", file, {
        "X-Filename": encodeURIComponent(file.name)
      })).path);
    } catch (er) {
      onErr(`${t("err_upload")}: ${file.name} (${er.message})`);
    }
  }
  return out;
}
// el holds a file input (click to choose) and also takes files dragged onto it
function dropZone(el, go) {
  $("input[type=file]", el).onchange = e => {
    const fs = [...e.target.files];
    e.target.value = "";
    go(fs);
  };
  el.ondragover = e => {
    if (!e.dataTransfer.types.includes("Files")) return;
    e.preventDefault();
    el.classList.add("over");
  };
  el.ondragleave = e => !el.contains(e.relatedTarget) && el.classList.remove("over");
  el.ondrop = e => {
    if (!e.dataTransfer.types.includes("Files")) return; // a reference board being reordered
    e.preventDefault();
    e.stopPropagation();
    el.classList.remove("over");
    go([...e.dataTransfer.files]);
  };
}
// a file dropped next to a drop area would open in the tab and lose the page (and an unsaved window)
addEventListener("dragover", e => e.dataTransfer.types.includes("Files") && e.preventDefault());
addEventListener("drop", e => e.dataTransfer.types.includes("Files") && e.preventDefault());
const pr = p => S.settings.priorities.indexOf(p);
const KINDS = ["project", "task", "todo"],
  PK = {
    task: "project",
    todo: "task"
  },
  CK = {
    project: "task",
    task: "todo"
  }; // parent kind / child kind
const kname = (k, pl) => t(
  `kind_${k}${pl?"_pl":""}${S.settings.agile?"_agile":""}`);
const kt = k => t(k).replace(/\{(project|task|todo)(s?)\}/g, (_, k, pl) =>
  kname(k, pl)).replace(/\{key_(\w+)\}/g, (_, k) => esc(keyName(S.settings
  .shortcuts[k] || ""))); // fills in the current names (agile or not) and keys
const isLoose = x => x.kind != "project" && !T.some(p => p.id == x.parent),
  looseItems = () => T.filter(isLoose); // tasks and todos with no parent
const kidsOf = id => T.filter(y => y.parent == id),
  allKids = id => kidsOf(id).flatMap(y => [y, ...allKids(y.id)]);
const KICON = {
  project: "M13 2 4 14h7l-1 8 9-12h-7z",
  task: "M17 3l4 4L7 21H3v-4z",
  todo: "M6 3h12v18l-6-4-6 4z"
};
const kicon = k =>
  `<span class="ki" style="background:${S.settings.kind_colors[k]}" title="${esc(kname(k))}" role="img" aria-label="${esc(kname(k))}"><svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${KICON[k]}"/></svg></span>`;
const SMILE =
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M20.5 12A8.5 8.5 0 1 1 12 3.5"/><path d="M8.5 14.5s1.3 1.8 3.5 1.8 3.5-1.8 3.5-1.8M9 9.5h.01M15 9.5h.01M19 2v5M16.5 4.5h5"/></svg>`;
// the custom emoji before a title (setting off: hidden, but kept). btn = a button that opens the picker; inside other buttons only the emoji shows
const emo = (x, btn) => !S.settings.emoji ? "" : btn ?
  `<button type="button" class="emo ${x.emoji?"":"empty"}" data-emo-of="${x.id}" title="${t("emoji_pick")}" aria-label="${t("emoji_pick")}">${x.emoji?esc(x.emoji):SMILE}</button>` :
  x.emoji ? `<span class="emo" aria-hidden="true">${esc(x.emoji)}</span>` : "";
const EMOJIS =
  "🟥 🟧 🟨 🟩 🟦 🟪 🟫 ⬛ ⬜ 🔴 🟠 🟡 🟢 🔵 🟣 🟤 ⚫ ⚪ ❤️ 🧡 💛 💚 💙 💜 🤎 🖤 🤍".split(
    " ");

function emojiMenu(anchor, cur, pick) {
  popMenu(anchor,
    `<div class="emp"><div class="mh">${t("emoji")}</div><div class="emog">${EMOJIS.map(c=>`<button type="button" data-emo="${c}" class="${c==cur?"cur":""}" aria-label="${c}">${c}</button>`).join("")}</div>
    <div class="emc"><input id="emoin" maxlength="16" placeholder="${t("emoji_custom")}" aria-label="${t("emoji_custom")}" value="${esc(cur)}"><button type="button" class="primary" data-emo-ok>${t("apply")}</button></div>
    ${cur?`<button type="button" class="emrm" data-emo="">${t("emoji_none")}</button>`:""}</div>`,
    e => {
      const b = e.target.closest("[data-emo]");
      let v;
      if (b) v = b.dataset.emo;
      else if (e.target.closest("[data-emo-ok]")) v = $("#emoin").value
    .trim();
      else return; // clicks in the text box keep the menu open
      closeMenu();
      pick(v);
    });
  $("#emoin").onkeydown = e => {
    if (e.key == "Enter") {
      e.preventDefault();
      e.stopPropagation();
      closeMenu();
      pick(e.target.value.trim());
    }
  };
}
const emoClick = b => {
  const x = T.find(y => y.id == b.dataset.emoOf);
  emojiMenu(b, x.emoji, async v => {
    try {
      await api("POST", "/api/tasks", {
        id: x.id,
        emoji: v
      });
    } catch (er) {
      flash(er.message, true);
    }
    load();
  });
};
const PLUS =
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>`;
const MENU =
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg>`;
const snoozed = x => x.snoozed_until && new Date(x.snoozed_until) > new Date();
const bars = (on, n) => {
  const w = 80,
    g = 38,
    H = 495,
    W = n * w + (n - 1) *
    g; // n bars (one per priority level), the first `on` filled
  return `<svg class="bars" viewBox="0 0 ${W} ${H}" width="${(W/H*1.05).toFixed(2)}em" height="1.05em" aria-hidden="true">${[...Array(n)].map((_,i)=>`<rect class="${i<on?"on":"off"}" x="${i*(w+g)}" y="${n>1?H-(100+i*(H-100)/(n-1)):0}" width="${w}" height="${n>1?100+i*(H-100)/(n-1):H}" rx="40"/>`).join("")}</svg>`;
};
const pbars = p => {
  const n = S.settings.priorities.length,
    i = pr(p);
  return bars(i < 0 ? 0 : n - i, n);
};
// iconOnly (Board): the name moves to the tooltip and screen-reader label
const pbadge = (x, iconOnly) => iconOnly ?
  `<button type="button" class="pb" data-pm="${x.id}" title="${t("priority")}: ${esc(t(x.priority))}" aria-label="${t("priority")}: ${esc(t(x.priority))}">${pbars(x.priority)}</button>` :
  `<button type="button" class="pb" data-pm="${x.id}" title="${t("priority")}">${pbars(x.priority)}${esc(t(x.priority))}</button>`;
const keyName = c => c.replace("ArrowUp", "↑").replace("ArrowDown",
"↓"); // "Alt+ArrowUp" shows as "Alt+↑"
const combo = e => [e.ctrlKey && "Ctrl", e.altKey && "Alt", e.shiftKey &&
  "Shift", e.metaKey && "Meta", e.key == " " ? "Space" : e.key?.length == 1 ?
  e.key.toUpperCase() : e.key
].filter(Boolean).join("+"); // e.g. "Shift+Enter", "Ctrl+S"
const chip = (txt, cls = "") => `<span class="chip ${cls}">${txt}</span>`;
const GEAR =
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>`;
const INFO =
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/></svg>`;
let tipN =
0; // info icon with its text in a hover box; focusable so keyboard users can show it too
// go = "category:element id" of the setting it explains: the box then ends with a link there (clicking the icon focuses it, so the box stays open to reach the link)
const tip = (text, id = "tip" + ++tipN, end, go) =>
  `<span class="ib tip" tabindex="0" role="img" aria-label="${t("more_info")}" aria-describedby="${id}">${INFO}<span class="tipbox${end?" end":""}" ${go?"":'role="tooltip"'} id="${id}">${text}${go?goLink(go):""}</span></span>`;
const goLink = go => {
  const [c, id] = go.split(":"), it = setItems().find(i => i[1] == id);
  return `<button type="button" class="tipgo" data-go="${go}">${GEAR}<span>${t("settings")} › ${t("cat_"+c)}${it?" › "+kt(it[2]):""}</span></button>`;
};
const PAY_COLORS = {
  Wechat: "#07c160",
  Alipay: "#1677ff",
  Paypal: "#003087",
  Stripe: "#635bff",
  Zelle: "#6d1ed4",
  Venmo: "#008cff",
  Vgen: "#ff5c38"
};
const payIcon = n => {
  if (!n) return "";
  const u = S.settings.payment_icons[n];
  if (u) return `<img class="picon" src="${esc(u)}" alt="">`;
  const c = PAY_COLORS[n] ||
    `hsl(${[...n].reduce((h,ch)=>(h*31+ch.codePointAt(0))>>>0,7)%360} 55% 42%)`; // other methods: a steady colour from the name
  return `<span class="picon" style="background:${c}" aria-hidden="true">${esc([...n][0].toUpperCase())}</span>`;
};
// any amount below the price is a part payment; no amount noted counts as fully paid
const payState = x => {
  const a = parseFloat(x.paid_amount);
  return !x.paid || a === 0 ? "no" : a < parseFloat(x.price) ? "partial" : "yes";
};
const payChip = x => {
  const s = payState(x);
  return chip((s == "no" ? '<span aria-hidden="true">✕</span> ' : payIcon(x.payment_method)) + t(s), {no: "bad", partial: "part", yes: "ok"}[s]);
};
// [category, element id to jump to, label]; the open category lists its items under it, and search looks through all of them
const setItems = () => [
  ["calendars", "set-google", "google_calendar"],
  ["display", "sth", "theme"],
  ["animations", "set-anim", "animations"],
  ["animations", "set-confetti", "confetti"],
  ["display", "set-kcol", "kind_colors"],
  ["display", "set-emoji", "emoji"],
  ["structure", "set-agile", "agile"],
  ["structure", "set-porder", "project_order"],
  ["structure", "set-todo-order", "todo_done_last"],
  ["structure", "set-delch", "delete_children"],
  ["board", "set-completed", "completed_limit"],
  ["board", "set-autoclear", "completed_auto_clear"],
  ["board", "set-todos", "todos_on_board"],
  ["calendar", "set-rwip", "records_to_wip"],
  ["newtask", "sdp", "default_priority"],
  ["newtask", "sdt", "default_due_time"],
  ["newtask", "set-ready", "ready_priorities"],
  ["newtask", "set-paid-ready", "paid_ready"],
  ["fields", "tg-types", "types_label"],
  ["fields", "tg-socials", "socials_label"],
  ["fields", "tg-title", "title_format"],
  ["payments", "scur", "currency"],
  ["payments", "set-icur", "insight_currencies"],
  ["payments", "tg-pay", "payment_methods_label"], ...Object.keys(S.settings
    .shortcuts).map(k => ["shortcuts", "sc-" + k, "sc_" + k]),
  ["display", "set-wipcards", "wip_on_cards"],
  ["due", "set-duewarn", "due_warn_days"],
  ["due", "set-plan", "plan_check"],
  ["due", "set-wdays", "work_days"],
  ["due", "set-dayh", "day_hours"],
  ["due", "set-weekh", "week_hours"],
  ["due", "set-planwarn", "plan_warn"],
  ["data", "set-boards", "ref_boards_max"],
  ["data", "set-formats", "upload_formats"],
  ["data", "set-fp", "finished_photos"],
  ["data", "set-fpath", "cat_file"]
];
// opens Settings at one setting and highlights it; from another page it goes there with the setting in the address
function goSetting(tab, id) {
  if (view != "settings") {
    location.href = `/settings#${tab}:${id}`;
    return;
  }
  stab = localStorage.stab = tab;
  render();
  const el = $("#" + id);
  if (el) {
    el.scrollIntoView({
      block: "center"
    });
    (el.closest(".settings") || el).classList.add("flashset");
  }
}

/* ---------- small popup menus (priority, snooze) ---------- */
function closeMenu() {
  $("#pmenu")?.remove();
}

function popMenu(anchor, html, onpick) {
  const old = $("#pmenu");
  closeMenu();
  if (old && old._a === anchor)
return; // clicking the same button again closes it
  const m = document.createElement("div");
  m.id = "pmenu";
  m._a = anchor;
  m.setAttribute("role", "menu");
  m.innerHTML = html;
  (anchor.closest("dialog") || document.body).appendChild(
  m); // inside the dialog, or the modal would block it
  const r = anchor.getBoundingClientRect(),
    h = m.offsetHeight,
    w = m.offsetWidth;
  m.style.left = Math.max(8, Math.min(r.left, innerWidth - w - 8)) + "px";
  m.style.top = (r.bottom + 4 + h > innerHeight ? Math.max(8, r.top - h - 4) : r
    .bottom + 4) + "px";
  m.onclick = onpick;
}

function prioMenu(anchor, cur, pick) {
  const P = S.settings.priorities;
  popMenu(anchor, P.map((p, i) =>
      `<button type="button" role="menuitem" data-p="${i}" class="${p==cur?"cur":""}">${bars(P.length-i,P.length)}<span>${esc(t(p))}</span></button>`
      ).join(""),
    e => {
      const b = e.target.closest("[data-p]");
      if (b) {
        closeMenu();
        pick(P[+b.dataset.p]);
      }
    });
}
const pmClick = b => {
  const x = T.find(y => y.id == b.dataset.pm);
  prioMenu(b, x.priority, async p => {
    await api("POST", "/api/tasks", {
      id: x.id,
      priority: p
    });
    load();
  });
};
const SNOOZES = [
  ["1h", 60],
  ["2h", 120],
  ["1d", 1440],
  ["2d", 2880],
  ["7d", 10080]
];
const snooze = async (id, mins) => {
  await api("POST", "/api/tasks", {
    id,
    snoozed_until: localISO(new Date(Date.now() + mins * 6e4))
  });
  load();
};

function snoozeMenu(anchor, id) {
  popMenu(anchor, `<div class="mh">${t("snooze_for")}</div>` + SNOOZES.map(([k,
        m
      ]) =>
      `<button type="button" role="menuitem" data-sz="${m}">${t("snooze_"+k)}</button>`
      ).join("") +
    `<div class="mh">${t("snooze_custom")}</div><div class="cz"><input id="czn" type="number" min="1" value="3"><select id="czu"><option value="1">${t("unit_min")}</option><option value="60" selected>${t("unit_h")}</option><option value="1440">${t("unit_d")}</option></select><button type="button" class="primary" data-cz>${t("snooze_ok")}</button></div>`,
    e => {
      let mins;
      const b = e.target.closest("[data-sz]");
      if (b) mins = +b.dataset.sz;
      else if (e.target.closest("[data-cz]")) {
        const n = +$("#czn").value;
        if (!(n > 0)) return;
        mins = n * +$("#czu").value;
      } else return; // clicks inside the custom inputs keep the menu open
      if (isNaN(new Date(Date.now() + mins * 6e4))) return;
      closeMenu();
      snooze(id, mins);
    });
}
/* a range picked with two sliders or typed in; apply(null) = no range. read() turns typed text into a number ("" = open end) and throws if it can't */
function rangeMenu(anchor, {
  max,
  step,
  val,
  show,
  read,
  extra = "",
  apply
}) {
  const sv = v => Math.min(v, max),
    lab = [t("range_min"), t("range_max")];
  popMenu(anchor,
    `<div class="rpop"><div class="dual"><i></i>${val.map((v,i)=>`<input type="range" min="0" max="${max}" step="${step}" value="${sv(v)}" aria-label="${lab[i]}">`).join("")}</div>
    <div class="rin">${val.map((v,i)=>`<input value="${esc(show(v))}" aria-label="${lab[i]}">`).join("–")}</div>${extra}
    <div class="racts"><button type="button" data-rc>${t("clear")}</button><button type="button" class="primary" data-ra>${t("apply")}</button></div></div>`,
    e => {
      if (e.target.closest("[data-rc]")) {
        apply(null, null);
        closeMenu();
      } else if (e.target.closest("[data-ra]")) go();
    });
  const m = $("#pmenu"),
    rs = [...m.querySelectorAll(".dual input")],
    ts = [...m.querySelectorAll(".rin input")],
    fill = $(".dual i", m);
  const paint = () => {
    const [a, b] = rs.map(r => +r.value).sort((x, y) => x - y);
    fill.style.left = a / max * 100 + "%";
    fill.style.width = (b - a) / max * 100 + "%";
  };
  rs.forEach(r => r.oninput = () => {
    const v = rs.map(r => +r.value).sort((x, y) => x - y);
    ts.forEach((x, i) => {
      x.value = show(v[i]);
      x.classList.remove("bad");
    });
    paint();
  });
  ts.forEach((x, i) => x.onchange = () => {
    try {
      const v = read(x.value);
      rs[i].value = v === "" ? (i ? max : 0) : sv(v);
      x.classList.remove("bad");
    } catch {
      x.classList.add("bad")
    };
    paint();
  });

  function go() {
    let lo, hi;
    try {
      lo = read(ts[0].value);
      hi = read(ts[1].value);
    } catch {
      return ts.forEach(x => {
        try {
          read(x.value);
        } catch {
          x.classList.add("bad")
        };
      })
    };
    lo = lo === "" ? 0 : lo;
    hi = hi === "" ? Infinity : hi;
    if (lo > hi)[lo, hi] = [hi, lo];
    apply(lo <= 0 && hi >= max ? null : [lo, hi], m);
    closeMenu();
  } // a range covering everything is no range
  m.onkeydown = e => {
    if (e.key == "Enter") {
      e.preventDefault();
      go();
    }
  };
  paint();
}
const numRead = v => {
  v = v.trim();
  if (!v) return "";
  const n = +v;
  if (!(n >= 0 && isFinite(n))) throw 0;
  return n;
};
const lastPrice = () => {
  try {
    const [a, b] = JSON.parse(localStorage.priceRange);
    return [a, b ?? Infinity];
  } catch {
    return null
  };
}; // JSON keeps an open end as null
const fullTitle = x => {
  const nets = [...new Set(safe(x.client_socials).map(r => r.net))].join("/");
  const parts = {
    type: x.type,
    social: nets,
    title: x.title,
    price: x.price && x.price + cur(x),
    paid: payState(x) != "no" && t(payState(x))
  };
  return S.settings.title_order.map(k => parts[k]).filter(Boolean).join(" - ");
};
const sel_ = (n, o, v, blank) =>
  `<select name="${n}">${blank?'<option value=""></option>':""}${o.map(a=>`<option ${a==v?"selected":""}>${esc(a)}</option>`).join("")}</select>`;
const withVal = (list, v) => v && !list.includes(v) ? [...list, v] : list;
const curSel = (n, v) => sel_(n, CURS.includes(v) ? CURS : [...CURS, v], v);

/* ---------- date & time picker ---------- */
const dtField = (name, val, mode) =>
  `<div class="dt" data-mode="${mode}"><input type="hidden" name="${name}" value="${esc(val)}"><button type="button" class="dtbtn"></button><button type="button" class="dtx" title="${t("clear")}">×</button><div class="pop hide"></div></div>`;

function bindDt(el) {
  const inp = $("input", el),
    btn = $(".dtbtn", el),
    clr = $(".dtx", el),
    pop = $(".pop", el);
  let vy, vm;
  const val = () => inp.value ? new Date(inp.value) : null;
  const label = () => {
    btn.textContent = "📅  " + (inp.value ? fmtDT(inp.value) : t(
      "pick_datetime"));
    btn.classList.toggle("empty", !inp.value);
    clr.classList.toggle("hide", !inp.value);
  };
  const defTime = () => {
    if (el.dataset.mode == "now") {
      const n = new Date();
      return [n.getHours(), n.getMinutes()];
    }
    return S.settings.default_due_time.split(":").map(Number);
  };
  const setVal = (y, m, d, h, mi) => {
    inp.value = localISO(new Date(y, m, d, h, mi));
    label();
  };
  const pickDay = (y, m, d) => {
    const c = val(),
      [h, mi] = c ? [c.getHours(), c.getMinutes()] : defTime();
    setVal(y, m, d, h, mi);
    vy = y;
    vm = m;
    draw();
  };

  function draw() {
    const c = val(),
      now = new Date(),
      ws = L.week_start | 0,
      lead = (new Date(vy, vm, 1).getDay() - ws + 7) % 7,
      n = new Date(vy, vm + 1, 0).getDate();
    const same = (d, y, m, dd) => d && d.getFullYear() == y && d.getMonth() ==
      m && d.getDate() == dd;
    const wd = [...Array(7)].map((_, i) =>
      `<b>${new Date(2024,0,7+(i+ws)%7).toLocaleDateString(loc(),{weekday:"narrow"})}</b>`
      ).join("");
    const days = [...Array(lead)].map(() => "<i></i>").join("") + [...Array(n)]
      .map((_, i) =>
        `<button type="button" class="day ${same(now,vy,vm,i+1)?"today":""} ${same(c,vy,vm,i+1)?"on":""}" data-day="${i+1}">${i+1}</button>`
        ).join("");
    const mins = [...Array(12)].map((_, i) => i * 5);
    if (c && !mins.includes(c.getMinutes())) mins.push(c.getMinutes()), mins
      .sort((a, b) => a - b);
    pop.innerHTML =
      `<div class="cal-h"><button type="button" data-nav="-1">‹</button><span>${new Date(vy,vm,1).toLocaleDateString(loc(),{year:"numeric",month:"long"})}</span><button type="button" data-nav="1">›</button></div>
    <div class="cal">${wd}${days}</div>
    <div class="quick"><button type="button" data-q="0">${t("today")}</button><button type="button" data-q="1">${t("tomorrow")}</button><button type="button" data-q="7">${t("next_week")}</button></div>
    <div class="tsel"><span>${t("time")}</span><select class="th_" ${c?"":"disabled"} aria-label="${t("hour")}">${[...Array(24)].map((_,h)=>`<option value="${h}" ${c&&c.getHours()==h?"selected":""}>${fmtT(h,0).replace(":00","")}</option>`).join("")}</select>:
    <select class="tm_" ${c?"":"disabled"} aria-label="${t("minute")}">${mins.map(m=>`<option value="${m}" ${c&&c.getMinutes()==m?"selected":""}>${pad(m)}</option>`).join("")}</select>
    <button type="button" class="primary" data-done>${t("done")}</button></div>`;
  }
  pop.onclick = e => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.nav) {
      const d = new Date(vy, vm + +b.dataset.nav, 1);
      vy = d.getFullYear();
      vm = d.getMonth();
      draw();
    } else if (b.dataset.day) pickDay(vy, vm, +b.dataset.day);
    else if (b.dataset.q) {
      const d = new Date(Date.now() + +b.dataset.q * 864e5);
      pickDay(d.getFullYear(), d.getMonth(), d.getDate());
    } else if ("done" in b.dataset) pop.classList.add("hide");
  };
  pop.onchange = () => {
    const c = val();
    if (c) setVal(c.getFullYear(), c.getMonth(), c.getDate(), +$(".th_", pop)
      .value, +$(".tm_", pop).value);
  };
  btn.onclick = () => {
    if (!pop.classList.contains("hide")) return pop.classList.add("hide");
    document.querySelectorAll(".dt .pop").forEach(p => p.classList.add(
      "hide"));
    const b = val() || new Date();
    vy = b.getFullYear();
    vm = b.getMonth();
    draw();
    pop.classList.remove("hide");
  };
  clr.onclick = () => {
    inp.value = "";
    label();
    pop.classList.add("hide");
  };
  label();
}
document.addEventListener("click", e => {
  const path = e
.composedPath(); // composedPath: the clicked node may already be re-rendered away
  const pm = $("#pmenu");
  if (pm && !path.includes(pm) && !path.includes(pm._a)) closeMenu();
  document.querySelectorAll(".dt .pop:not(.hide)").forEach(p => {
    if (!path.includes(p.parentElement)) p.classList.add("hide");
  });
  // a click on an empty part of the page closes the details panel; cards, rows, controls, menus and windows keep it
  if (sel && !path.some(n => n.matches?.(
      "#detail,dialog,#pmenu,.card,[data-row],[data-pick],button,a,input,select,textarea,label,.tip"
      )))(sel = null, render());
});
document.addEventListener("keydown", e => {
  if (e.key == "Escape" && document.activeElement?.closest?.(".tip")) {
    e.preventDefault();
    return document.activeElement.blur();
  }
  if (e.key != "Escape" || $("#dlg").open || $("#ask").open) return;
  if ($("#pmenu")) closeMenu();
  else if (sel) {
    sel = null;
    render();
  }
});
$("#dlg").addEventListener("cancel", e => {
  const open = document.querySelectorAll(".dt .pop:not(.hide)");
  if (open.length || $("#pmenu")) {
    e.preventDefault();
    open.forEach(p => p.classList.add("hide"));
    closeMenu();
  }
});

/* ---------- list / board ---------- */
function chrome() {
  $("#appname").textContent = t("app");
  const vname = v => v == "projects" ? kname("project", 1) : t(v);
  document.title = `${vname(view)} · ${t("app")}`;
  document.querySelectorAll("[data-v]").forEach(b => {
    if (b.id == "gear") {
      b.innerHTML = GEAR;
      b.title = t("settings");
      b.setAttribute("aria-label", t("settings"));
    } else b.textContent = vname(b.dataset.v);
    if (b.dataset.v == view) b.setAttribute("aria-current", "page");
    else b.removeAttribute("aria-current");
  });
  $("#add").textContent = t("create");
  $("#add").onclick = e => popMenu(e.currentTarget, KINDS.map(k =>
      `<button type="button" role="menuitem" data-k="${k}"><span aria-hidden="true">${kicon(k)}</span>${esc(kname(k))}</button>`
      ).join(""),
    e => {
      const b = e.target.closest("[data-k]");
      if (b) {
        closeMenu();
        edit({
          kind: b.dataset.k
        });
      }
    });
  const ls = $("#lang");
  ls.title = t("language");
  ls.innerHTML = Object.entries(S.languages).map(([c, n]) =>
    `<option value="${c}" ${c==S.settings.language?"selected":""}>${esc(n)}</option>`
    ).join("");
  ls.onchange = async () => {
    await api("POST", "/api/settings", {
      language: ls.value
    });
    load();
  };
}
// the header stays at the top; the stopwatch bar and scrolled-to items keep clear of it
new ResizeObserver(([e]) => document.documentElement.style.setProperty("--hh", e.target.offsetHeight + "px")).observe($("header"));
const DONE_MS = 7000,
  pending = {}; // task id -> its Mark done countdown (see cdStart)
const CHECK = "M140 255L240 375L410 165";
const doneIcon = on => on ? SEAL_SVG :
  `<svg viewBox="0 0 550 550" aria-hidden="true" style="color:var(--accent)"><circle cx="275" cy="275" r="262" fill="none" stroke="currentColor" stroke-width="26"/><path d="${CHECK}" fill="none" stroke="currentColor" stroke-width="96" stroke-linecap="round" stroke-linejoin="round"/><path d="${CHECK}" fill="none" stroke="var(--card)" stroke-width="50" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
// a finished card's big tick: a scalloped green seal, tilted
const SEAL_SVG = `<svg class="sealsvg" viewBox="0 0 550 550" aria-hidden="true"><polygon points="${[...Array(32)].map((_, i) => {
    const a = i * Math.PI / 16,
      r = i % 2 ? 255 : 275;
    return `${(275 + r * Math.sin(a)).toFixed(1)},${(275 - r * Math.cos(a)).toFixed(1)}`;
  }).join(" ")}" fill="#00873a" stroke="#00873a" stroke-width="20" stroke-linejoin="round"/><circle cx="275" cy="275" r="205" fill="none" stroke="#fff" stroke-width="14" stroke-dasharray="4 26" stroke-linecap="round"/><path d="${CHECK}" fill="none" stroke="#fff" stroke-width="80" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const SEAL = () => `<span class="seal" role="img" aria-label="${t("Completed")}" title="${t("Completed")}">${SEAL_SVG}</span>`;
const doneBtn = (x, txt) => {
  const p = pending[x.id];
  return x.status == "Completed" ? "" :
    `<button type="button" class="${txt?"sm":"ib"} mdone" data-a="done" data-id="${x.id}" aria-pressed="${!!p}" aria-label="${t("mark_done")}" title="${t(p?"done_undo_hint":"mark_done")}">${doneIcon(p)}${txt?t("mark_done"):""}</button>`;
}; // icon only; the label stays "Mark done" and aria-pressed tells whether the countdown runs
// Mark done and the Completed column's broom count down 7 seconds: a second click cancels, pointing at the button again pauses
// a countdown is {key, go, left, t0, timer, back}; t0 = null while paused, back = the pointer has left its button once
const cdLeft = c => c.left - (c.t0 ? Date.now() - c.t0 : 0);
const cdBar = c => c ?
  `<div class="cd" data-cd="${c.key}"><i style="animation-duration:${DONE_MS}ms;animation-delay:-${DONE_MS-cdLeft(c)}ms;animation-play-state:${c.t0?"running":"paused"}"></i></div>` : "";
const cdRun = (c, on) => {
  if (!c || !!c.t0 == on) return;
  if (on) {
    c.t0 = Date.now();
    c.timer = setTimeout(c.go, c.left);
  } else {
    clearTimeout(c.timer);
    c.left = cdLeft(c);
    c.t0 = null;
  }
  document.querySelectorAll(`[data-cd="${c.key}"] i`).forEach(i => i.style.animationPlayState = on ? "running" : "paused");
};
const cdStart = (key, go) => {
  const c = {
    key,
    go,
    left: DONE_MS,
    t0: null
  };
  cdRun(c, true);
  return c;
};
const cdOf = b => b.dataset.a == "clear" ? clearing : pending[b.dataset.id];
document.addEventListener("mouseover", e => {
  const b = e.target.closest?.('[data-a="clear"],[data-a="done"]'),
    c = b && cdOf(b);
  if (c?.back) cdRun(c, false);
});
document.addEventListener("mouseout", e => {
  const b = e.target.closest?.('[data-a="clear"],[data-a="done"]'),
    c = b && cdOf(b);
  if (c && !b.contains(e.relatedTarget)) {
    c.back = true;
    cdRun(c, true);
  }
});
let clearing = null; // the broom's countdown
const BROOM =
  `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 3l-7.5 7.5"/><path d="M8.5 9.5l6 6"/><path d="M8.5 9.5C6 10 4 12 3 15l2 1 1.5-1.5L6 17l2.5 1.5L10 17l.5 3c3-1 5-3 5.5-5.5"/></svg>`;
const clearBtn = () =>
  `<button type="button" class="ib clr ${clearing?"on":""}" data-a="clear" aria-pressed="${!!clearing}" aria-label="${t("clear_completed")}" title="${t(clearing?"clear_undo_hint":"clear_hint")}">${BROOM}</button>`;
const clearBar = () => cdBar(clearing);
const doneBar = x => cdBar(pending[x.id]);
/* ---------- stopwatch and time records ---------- */
const running = () => R.find(r => !r.end);
const secsOf = r => Math.max(0, ((r.end ? new Date(r.end) : new Date()) - new Date(r.start)) / 1000);
const spent = ids => R.filter(r => !r.plan && ids.includes(r.item)).reduce((a, r) => a + secsOf(r), 0);
const fmtSecs = s => fmtDur(Math.round(s / 60));
const clock = s => {
  s = Math.floor(s);
  return `${pad(Math.floor(s/3600))}:${pad(Math.floor(s/60)%60)}:${pad(s%60)}`;
};
const hm = v => {
  const d = new Date(v);
  return fmtT(d.getHours(), d.getMinutes());
};
// time spent on an item and everything inside it; full = also say how much of it is the item's own
const spentTxt = (x, full) => {
  const all = spent([x.id, ...allKids(x.id).map(y => y.id)]),
    own = spent([x.id]);
  return full && own && own != all ? `${fmtSecs(all)} (${t("time_spent_own")} ${fmtSecs(own)})` : fmtSecs(all);
};
// the item's own records, newest first; each links to its day on the Calendar
const sessions = x => {
  const l = R.filter(r => r.item == x.id).sort((a, b) => b.start.localeCompare(a.start));
  return l.length ? `<dt>${t("sessions")}</dt><dd><div class="sess">${l.map(r=>`<a href="/calendar#${r.start.slice(0,10)}" data-rec="${r.id}" class="${r.plan?"plan":""}">${esc(fmtD(new Date(r.start)))} · ${hm(r.start)}–${r.end?hm(r.end):"…"} (${fmtSecs(secsOf(r))})${r.plan?` · ${t("planned")}`:""}${r.end?"":` · ${t("blk_running")}`}</a>`).join("")}</div></dd>` : "";
};
const logBtn = x => `<button type="button" class="sm" data-a="log" data-id="${x.id}">+ ${t("blk_log")}</button>`;
// drawn like the Mark done icons: the same ring, and an outlined mark inside it
const TRI = "M225 175V375L385 275Z";
const PLAY =
  `<svg viewBox="0 0 550 550" aria-hidden="true" style="color:var(--accent)"><circle cx="275" cy="275" r="262" fill="none" stroke="currentColor" stroke-width="26"/><path d="${TRI}" fill="currentColor" stroke="currentColor" stroke-width="96" stroke-linejoin="round"/><path d="${TRI}" fill="var(--card)" stroke="var(--card)" stroke-width="50" stroke-linejoin="round"/></svg>`;
const STOP = (c = "var(--danger)") =>
  `<svg viewBox="0 0 550 550" aria-hidden="true"><circle cx="275" cy="275" r="275" fill="${c}"/><rect x="190" y="190" width="170" height="170" rx="30" fill="#fff"/></svg>`;
// start / stop the stopwatch on an item; finished items have none, unless it is the one running
const watchBtn = x => {
  const on = running()?.item == x.id;
  return x.status == "Completed" && !on ? "" :
    `<button type="button" class="ib watch" data-a="watch" data-id="${x.id}" aria-pressed="${on}" aria-label="${t("stopwatch")}" title="${t(on?"watch_stop":"watch_start")}">${on?STOP():PLAY}</button>`;
};
// seconds from "01:30:05", "1:30" (h:mm) or a length written like an estimate ("1h", "1.5h", "1h30min", "90" = minutes); null if it can't be read
const parseClock = v => {
  const m = /^(\d{1,3}):([0-5]?\d)(?::([0-5]?\d))?$/.exec(v.trim());
  if (m) return m[1] * 3600 + m[2] * 60 + +(m[3] || 0);
  try {
    const n = parseDur(v);
    return n === "" ? null : n * 60;
  } catch {
    return null;
  }
};
console.assert([" 01:30:05 ", "0:0:6", "1:30", "1h", "1.5h", "1h30min", "90", "1:60", "abc", ""].map(parseClock).join() == "5405,6,5400,3600,5400,5400,5400,,,", "parseClock");
const TRASH =
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>`;
// Stop doesn't save: the record runs on until its time is checked in the bar and logged, or thrown away. {id, at} = the record and when Stop was pressed
const review = () => kept("WREV", {});
// the bar under the header while the stopwatch runs
function watchBar() {
  const w = $("#watch"),
    r = running(),
    x = r && T.find(y => y.id == r.item),
    rv = review();
  w.hidden = !x;
  if (!x) {
    w.dataset.rev = "";
    return w.innerHTML = "";
  }
  if (rv.id == r.id && w.dataset.rev == r.id) return; // the check form is open: drawing it again would lose what was typed
  w.dataset.rev = rv.id == r.id ? r.id : "";
  const path = [];
  for (let p = T.find(y => y.id == x.parent); p; p = T.find(y => y.id == p.parent)) path.unshift(p.title);
  const head =
    `<div class="wmain"><span class="wl">${t("watch_now")}</span><button type="button" class="wx" data-pick="${x.id}">${kicon(x.kind)}${emo(x)}<span>${esc(x.title)}</span></button><small class="dim">${path.length?esc(path.join(" › "))+" · ":""}${t("watch_since")} ${hm(r.start)}</small></div>`;
  w.innerHTML = rv.id != r.id ? `${head}
    <div class="wright"><b class="wt">${clock(secsOf(r))}</b><button type="button" class="wstop" data-a="watch" data-id="${x.id}" aria-label="${t("watch_stop")}" title="${t("watch_stop")}">${STOP("var(--accent)")}</button></div>` : `${head}
    <button type="button" class="ib wdel" data-wdel aria-label="${t("watch_discard")}" title="${t("watch_discard")}">${TRASH}</button>
    <form class="wform" novalidate><label class="wdur"><span>${t("time_spent")}</span><input name="dur" value="${clock((new Date(rv.at) - new Date(r.start)) / 1000)}" autocomplete="off" spellcheck="false" aria-describedby="wfmt"></label>
    <small id="wfmt" class="dim">${t("watch_format")}</small><em class="ferr" role="alert"></em>
    <div class="wopts"><label class="chk"><input type="checkbox" name="log" checked> ${t("blk_log")}</label>${x.status=="Completed"?"":`<label class="chk"><input type="checkbox" name="done"> ${t("mark_done")}</label>`}
    <button class="primary" type="submit">✓ ${t("blk_log")}</button></div></form>`;
}
const endReview = () => keep("WREV", {});
$("#watch").onclick = async e => {
  const pk = e.target.closest("[data-pick]"),
    b = e.target.closest("[data-a]");
  if (pk) pick(pk.dataset.pick);
  else if (b) act(b.dataset.a, b.dataset.id, b);
  else if (e.target.closest("[data-wdel]") && confirm(t("confirm_watch_discard"))) {
    try {
      await api("DELETE", "/api/records/" + running().id);
      endReview();
    } catch (er) {
      flash(er.message, true);
    }
    load();
  }
};
$("#watch").onchange = e => { // the button says what it will do
  const f = e.target.form,
    secs = e.target.name == "dur" && parseClock(e.target.value);
  if (secs) { // "1h" is shown back as 01:00:00, so it's clear how it was read
    e.target.value = clock(secs);
    $(".ferr", f).textContent = "";
  }
  if (f) $("[type=submit]", f).textContent = "✓ " + t(f.log.checked ? "blk_log" : f.done?.checked ? "mark_done" : "watch_discard");
};
$("#watch").onkeydown = e => { // Enter in the time sets it and moves to the button; only Enter on the button logs
  if (e.key != "Enter" || e.target.tagName != "INPUT") return;
  e.preventDefault();
  if (e.target.name != "dur") return;
  const f = e.target.form,
    secs = parseClock(e.target.value);
  $(".ferr", f).textContent = secs ? "" : t("err_watch_time");
  if (!secs) return;
  e.target.value = clock(secs);
  $("[type=submit]", f).focus();
};
$("#watch").onsubmit = async e => {
  e.preventDefault();
  const f = e.target,
    r = running(),
    x = T.find(y => y.id == r.item),
    log = f.log.checked,
    secs = parseClock(f.dur.value);
  if (log && !secs) {
    $(".ferr", f).textContent = t("err_watch_time");
    return f.dur.focus();
  }
  if (!log && !confirm(t("confirm_watch_discard"))) return;
  try {
    if (log) {
      const end = new Date(review().at), // it ends when Stop was pressed; a corrected time moves the start
        start = new Date(end - secs * 1000),
        iso = d => `${localISO(d)}:${pad(d.getSeconds())}`;
      await api("POST", "/api/records", {
        id: r.id,
        start: iso(start),
        end: iso(end)
      });
    } else await api("DELETE", "/api/records/" + r.id);
    endReview();
    if (f.done?.checked && !pending[x.id]) act("done", x.id); // the usual Mark done, with its countdown to undo
  } catch (er) {
    flash(er.message, true);
  }
  load();
};
setInterval(() => {
  const r = R && running(),
    el = $("#watch .wt");
  if (r && el) el.textContent = clock(secsOf(r));
  if (typeof calTick == "function") calTick(); // the Calendar's "now" line and running block
}, 1000);
const snoozeBtns = (x, cls = "sm") =>
  `${snoozed(x)?`<button class="${cls}" data-a="unsnz" data-id="${x.id}">${t("cancel_snooze")}</button>`:""}<button class="${cls}" data-a="snz" data-id="${x.id}">${t("snooze")} ▾</button>`;
const GRIP =
  `<span class="grip" aria-hidden="true"><svg viewBox="0 0 20 14" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"><path d="M2 2h16M2 7h16M2 12h16"/></svg></span>`; // only shows the row can be dragged
const todoBtn = (d, grip) => {
  const c = d.crossed ? "x" : d.status == "Completed" ? "done" : "";
  return `<button type="button" class="tdo ${c}" data-todo="${d.id}" aria-pressed="${!!c}" title="${kt("todo_hint")}"><span class="tdm" aria-hidden="true">${{x:"✕",done:"✓"}[c]||""}</span>${kicon("todo")}${emo(d)}<span class="tdt">${esc(d.title)}</span>${grip?GRIP:""}</button>`;
};
const addTodo = (p, info) =>
  `<div class="tdrow"><input class="tdin" data-addto="${p}" placeholder="${esc(kt("add_todo"))}" aria-label="${esc(kt("add_todo"))}">${info?tip(kt("info_todos"),undefined,1,"structure:set-todo-order"):""}</div>`;
const bySort = (a, b) => (+a.sort || 0) - (+b.sort || 0);
const todosOf = id => {
  const k = kidsOf(id).sort(bySort);
  return S.settings.todo_done_last ? [...k.filter(d => d.status !=
    "Completed"), ...k.filter(d => d.status == "Completed")] : k;
};
const todoList = x => x.kind != "task" ? "" :
  `<div class="todos">${todosOf(x.id).filter(d=>d.status!="Completed").map(d=>todoBtn(d)).join("")}${addTodo(x.id,1)}</div>`; // finished todos leave the card; the details panel still lists them
function card(x, board) {
  const par = T.find(y => y.id == x.parent),
    soc = safe(x.client_socials).map(s => `${esc(s.net)}: ${esc(s.handle)}`)
    .join(", ");
  const facts = [
    ["timeline", tlShow(x.timeline)],
    ["price", x.price && `${esc(x.price)} ${esc(cur(x))}`],
    ["estimate_short", esc(x.estimate)],
    ["time_spent", esc(spentTxt(x))],
    ["finished_at", x.status == "Completed" && esc(fmtDT(x.completed_at)), 1]
  ].filter(f => f[1]);
  const client = [x.client_name, x.client_email].filter(Boolean).map(esc)
    .concat(soc ? [soc] : []).join(" · "),
    bs = boardsOf(x),
    groups = [...bs.map((b, i) => [bname(b, i), b.photos]), ...S.settings.wip_on_cards ? [[t("wip_photos"), photosOf(x, "wip_photos")]] : []].filter(g => g[1].length),
    named = groups.length > 1 || bs.some(b => b.name); // one unnamed board looks as before: just the pictures
  return `<div class="card ${x.status=="Completed"?"fin":""} ${snoozed(x)?"snoozed":""} ${x.pinned?"pinned":""} ${sel==x.id?"sel":""}" data-id="${x.id}" ${board?'draggable="true"':""}>
  <div class="c-head">${x.status=="Completed"?`<div class="finmark" aria-hidden="true">${t("finished_big")}</div>`:""}${par?`<div class="c-par">↳ ${esc(par.title)}</div>`:""}<div class="c-top"><div class="c-title ttl">${pinBtn(x)}${kicon(x.kind)}${emo(x,1)}<span>${esc(fullTitle(x))}</span>${board?"":watchBtn(x)}</div><div class="acts-r">${board?watchBtn(x):pbadge(x)}${doneBtn(x)}${x.status=="Completed"?SEAL():""}</div></div>
  <div class="chips">${board?pbadge(x,1):""}${chip(esc(kname(x.kind)))}${x.kind=="project"?chip(`${kidsOf(x.id).length} ${esc(kname("task",kidsOf(x.id).length!=1))}`,"gray"):""}${x.type?chip(esc(x.type),"gray"):""}${board?"":chip(t(x.status),"gray")}${x.price?payChip(x):""}${snoozed(x)?chip("💤 "+esc(fmtDT(x.snoozed_until)),"zz"):""}</div></div>
  <div class="c-body"><div class="c-main">${facts.length?`<div class="facts">${facts.map(([k,v,w])=>`<div class="fact ${w?"wide":""}"><small>${t(k)}</small><span>${v}</span></div>`).join("")}</div>`:""}
  ${client?`<div class="c-line">👤 ${client}</div>`:""}${x.notes?`<div class="c-line c-notes">${esc(x.notes)}</div>`:""}</div>${dueBig(x)}</div>
  ${groups.length?`<div class="c-boards">${groups.map(([n,ph])=>`<div class="c-board">${named?`<small>${esc(n)}</small>`:""}<div class="c-thumbs">${ph.slice(0,4).map(pview).join("")}${ph.length>4?`<span class="more">+${ph.length-4}</span>`:""}</div></div>`).join("")}</div>`:""}${todoList(x)}
  <div class="c-foot">${doneBtn(x,1)}${logBtn(x)}<button class="sm" data-a="edit" data-id="${x.id}">${t("edit")}</button>${snoozeBtns(x)}<span class="sp"></span><button class="sm danger" data-a="del" data-id="${x.id}">${t("delete")}</button></div>${doneBar(x)}</div>`;
}

function render() {
  closeMenu();
  planC = null;
  chrome();
  watchBar();
  const m = $("#main");
  page(m); // each page's own script draws its part
  keep("F", F);
  keep("PF", PF);
  sessionStorage.sel = JSON.stringify(sel);
  detail();
  $("#foot").textContent =
    `${t("app")} · ${t("version")} ${S.version} · © ${S.year} ${S.author}`;
}
$("#main").onclick = e => {
  if (e.target.closest(".tip") && !e.target.closest("[data-go]")) return;
  const eo = e.target.closest("[data-emo-of]");
  if (eo) return emoClick(eo);
  const tg = e.target.closest("[data-tog]");
  if (tg) {
    const id = tg.dataset.tog;
    openT.has(id) ? openT.delete(id) : openT.add(id);
    localStorage.openT = JSON.stringify([...openT]);
    return render();
  }
  const rw = e.target.closest("[data-row]");
  if (rw && !e.target.closest("[data-a]")) return pick(rw.dataset
  .row); // a button in the row does its own thing
  const ex = e.target.closest("[data-all]");
  if (ex) {
    openT.clear();
    if (ex.dataset.all == "1") T.forEach(x => kidsOf(x.id).length && openT
      .add(x.id));
    localStorage.openT = JSON.stringify([...openT]);
    return render();
  }
  const pk = e.target.closest("[data-pick]");
  if (pk) return pickClick(e, pk);
  if (e.target.closest(".todos") && !e.target.closest("[data-go]")) return;
  if (e.target.closest("#side")) {
    localStorage.side = localStorage.side == "1" ? "0" : "1";
    return render();
  }
  const pm = e.target.closest("[data-pm]");
  if (pm) return pmClick(pm);
  const g = e.target.closest("[data-go]");
  if (g) return goSetting(...g.dataset.go.split(":"));
  const b = e.target.closest("[data-a]");
  if (b) return act(b.dataset.a, b.dataset.id, b);
  const c = e.target.closest(".card[data-id]");
  if (c) {
    sel = c.dataset.id;
    document.querySelectorAll(".card.sel").forEach(o => o.classList.remove(
      "sel"));
    c.classList.add("sel");
    detail();
  }
};
// todos on cards and in the details panel: click = done, hold = crossed out, either one again = open
async function setTodo(id, cross) {
  const d = T.find(y => y.id == id),
    open = d.status != "Completed",
    where = $("#detail").contains(document.activeElement) ? "#detail" :
    "#main";
  const body = open || cross && !d.crossed ? {
    id,
    status: "Completed",
    crossed: !!cross
  } : {
    id,
    status: "Waitlist"
  };
  const at = !body.crossed && body.status == "Completed" && $(`${where} [data-todo="${id}"]`)?.getBoundingClientRect();
  if (at) confetti(at.left + 12, at.top + at.height / 2); // the small puff, from the todo's tick
  try {
    await api("POST", "/api/tasks", body);
  } catch (er) {
    flash(er.message, true);
  }
  await load();
  $(`${where} [data-todo="${id}"]`)?.focus();
}
let holdT, held = false;
document.addEventListener("pointerdown", e => {
  const b = !e.target.closest(".grip") && e.target.closest("[data-todo]");
  held = false;
  clearTimeout(holdT);
  if (b) holdT = setTimeout(() => {
    held = true;
    setTodo(b.dataset.todo, 1);
  }, 500);
});
["pointerup", "pointercancel", "dragstart"].forEach(n => document
  .addEventListener(n, () => clearTimeout(holdT)));
document.addEventListener("click", e => {
  const b = e.target.closest("[data-todo]");
  if (!b || e.target.closest(".grip")) return;
  if (held) {
    held = false;
    return;
  }
  setTodo(b.dataset.todo, 0);
}); // a hold already crossed it
async function moveTodo(id, to, after) {
  const d = T.find(y => y.id == id),
    o = T.find(y => y.id == to);
  if (!o || id == to || !d.parent || o.parent != d.parent)
return; // only within one task's list
  const ids = kidsOf(d.parent).sort(bySort).map(y => y.id).filter(i => i !=
    id);
  ids.splice(ids.indexOf(to) + (after ? 1 : 0), 0, id);
  saveOrder(ids, id);
}
// drag to reorder, like SortableJS: the picked row lifts and follows the pointer, a dashed slot marks where it lands, the others slide aside (FLIP)
let tdDrag = null,
  pressTodo = false;
const rowOf = b => b.closest(".kids>div") ||
b; // details: the row with its Edit button; cards: the todo itself
const sibsOf = r => [...r.parentElement.children].filter(el => el.matches(
  "[data-todo],[data-kid]") || el.querySelector(":scope>[data-todo]"));
const dragId = el => el.dataset.kid || (el.dataset.todo ? el : el.querySelector(
  "[data-todo]")).dataset
.todo; // a row's item id, for todos and for a project's tasks
const slide = (els, fn) => {
  const first = new Map(els.map(el => [el, el.getBoundingClientRect().top]));
  fn(); // FLIP: measure, move, then animate from the old spot
  if (S.settings.animations) els.forEach(el => {
    const dy = first.get(el) - el.getBoundingClientRect().top;
    if (dy) el.animate([{
      transform: `translateY(${dy}px)`
    }, {
      transform: "none"
    }], {
      duration: 150,
      easing: "cubic-bezier(.2,.7,.3,1)"
    });
  });
};
document.addEventListener("pointerdown", e => {
  const b = e.target.closest("[data-todo],[data-kid]");
  pressTodo = !!b;
  if (!b || e.button || e.target.closest("[data-a]") || e.pointerType !=
    "mouse" && !e.target.closest(".grip"))
return; // touch: a row scrolls or (held) crosses out; drag it by the handle
  tdDrag = {
    b,
    row: rowOf(b),
    x0: e.clientX,
    y0: e.clientY,
    on: false
  };
});
document.addEventListener("dragstart", e => {
  if (pressTodo) e.preventDefault();
}, true); // a todo inside a board card must not drag the card
document.addEventListener("pointermove", e => {
  const d = tdDrag;
  if (!d) return;
  if (!d.on) {
    if (Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < 5)
  return; // a small wobble is still a click
    clearTimeout(holdT);
    const r = d.row.getBoundingClientRect();
    Object.assign(d, {
      on: true,
      dy: d.y0 - r.top,
      back: d.row.nextElementSibling,
      ghost: d.row.cloneNode(true)
    });
    d.ghost.classList.add("dghost");
    Object.assign(d.ghost.style, {
      left: r.left + "px",
      top: r.top + "px",
      width: r.width + "px",
      fontSize: getComputedStyle(d.row).fontSize
    });
    document.body.append(d.ghost);
    if (S.settings.animations) d.ghost.animate([{
      transform: "scale(1)",
      boxShadow: "none"
    }, {}], {
      duration: 120,
      easing: "ease-out"
    }); // lift
    d.row.classList.add("dslot");
    document.body.classList.add("dragging");
  }
  const sibs = sibsOf(d.row),
    lr = d.row.parentElement.getBoundingClientRect();
  d.ghost.style.top = Math.max(lr.top - 8, Math.min(e.clientY - d.dy, lr
    .bottom - d.ghost.offsetHeight + 8)) + "px";
  const base = d.row.getBoundingClientRect().top - d.row
  .offsetTop; // layout positions, so rows still sliding don't make it flicker
  const before = sibs.find(el => el != d.row && e.clientY < base + el
      .offsetTop + el.offsetHeight / 2),
    ref = before || sibs.at(-1).nextElementSibling;
  if (ref != d.row && d.row.nextElementSibling != ref) slide(sibs.filter(
    el => el != d.row), () => d.row.parentElement.insertBefore(d.row,
    ref));
});

function endDrag(save) {
  const d = tdDrag;
  tdDrag = null;
  pressTodo = false;
  if (!d?.on) return;
  held = true; // swallow the click that follows the drop
  const id = dragId(d.b),
    x = T.find(y => y.id == id);
  if (save && d.b.dataset.kid) {
    const l = sibsOf(d.row),
      i = l.indexOf(d.row),
      nb = l[i - 1] || l[i + 1],
      er = nb && besideErr(x, T.find(y => y.id == dragId(
      nb))); // a project's tasks follow the Projects page order
    if (er) {
      save = false;
      flash(kt(er), 1);
    }
  }
  if (!save) d.row.parentElement.insertBefore(d.row, d.back);
  const done = () => {
    d.ghost.remove();
    d.row.classList.remove("dslot");
    document.body.classList.remove("dragging");
    const shown = sibsOf(d.row).map(dragId),
      par = x.parent;
    const full = (d.b.dataset.kid ? pord(kidsOf(par)) : kidsOf(par).sort(
        bySort)).map(y => y.id),
      q = [...shown],
      ids = full.map(i => shown.includes(i) ? q.shift() :
      i); // a card hides finished todos: they keep their places
    if (save && ids.join() != full.join()) saveOrder(ids, id);
  };
  if (!S.settings.animations) return done();
  d.ghost.animate([{}, {
    top: d.row.getBoundingClientRect().top + "px",
    transform: "scale(1)",
    boxShadow: "none"
  }], {
    duration: 150,
    easing: "cubic-bezier(.2,.7,.3,1)",
    fill: "forwards"
  }).finished.then(done);
} // glide into the slot
document.addEventListener("pointerup", () => endDrag(true));
document.addEventListener("pointercancel", () => endDrag(false));
document.addEventListener("keydown", e => {
  if (e.key == "Escape" && tdDrag?.on) {
    e.stopPropagation();
    endDrag(false);
  }
}, true);
async function saveOrder(ids, id) {
  const where = $("#detail").contains(document.activeElement) ? "#detail" :
    "#main";
  try {
    await api("POST", "/api/tasks/order", {
      ids
    });
  } catch (er) {
    flash(er.message, true);
  }
  await load();
  $(`${where} [data-todo="${id}"],${where} [data-kid="${id}"] .lnk`)?.focus();
}
document.addEventListener("click", e => {
  if (held && e.target.closest("[data-kid]")) {
    held = false;
    e.stopPropagation();
  }
}, true); // the click after dropping a task doesn't open it
document.addEventListener("contextmenu", e => {
  if (e.target.closest("[data-todo]")) e.preventDefault();
}); // touch: a hold opens no menu
document.addEventListener("keydown", async e => {
  const b = e.target.closest?.("[data-todo]"),
    c = combo(e),
    K = S.settings.shortcuts,
    up = c == K.move_up,
    dn = c == K.move_down;
  if (b && c == K.cross_out) {
    e.preventDefault();
    return setTodo(b.dataset.todo, 1);
  } // keyboard way to cross out
  if (b && (up || dn)) {
    e.preventDefault();
    const l = [...b.closest(".todos,.kids").querySelectorAll(
        "[data-todo]")],
      n = l[l.indexOf(b) + (up ? -1 : 1)];
    return n && moveTodo(b.dataset.todo, n.dataset.todo, dn);
  }
  const k = e.target.closest?.("#detail [data-kid]");
  if (k && (up || dn)) {
    e.preventDefault();
    return moveRow(k.dataset.kid, dn);
  }
  const p = e.target.dataset?.addto;
  if (!p || e.key != "Enter") return;
  e.preventDefault();
  const title = e.target.value.trim();
  if (!title) return;
  const where = e.target.closest("#detail") ? "#detail" : "#main";
  try {
    await api("POST", "/api/tasks", {
      kind: "todo",
      parent: p,
      title
    });
    await load();
    $(`${where} [data-addto="${p}"]`)?.focus();
  } catch (er) {
    flash(er.message, true);
  }
}); // stay in the box to add the next one
$("#main").addEventListener("keydown", e => {
  if (e.target.matches(".leaf,[data-row]") && (e.key == "Enter" || e.key ==
      " ")) {
    e.preventDefault();
    return pick(e.target.dataset.pick || e.target.dataset.row);
  }
  const c = combo(e),
    K = S.settings.shortcuts;
  if ((c == K.move_up || c == K.move_down) && e.target.matches(
    "[data-row]")) {
    e.preventDefault();
    moveRow(e.target.dataset.row, c == K.move_down);
  }
});
/* ---------- projects tree ---------- */
const openT = new Set(JSON.parse(localStorage.openT ||
"[]")); // expanded items, kept across redraws
const PF0 = {
    status: "all",
    prio: "all",
    type: [],
    paid: []
  },
  PF = kept("PF", PF0); // Projects page filters
for (const f of [F, PF])
  for (const k of ["type", "paid"])
    if (!Array.isArray(f[k])) f[k] = []; // a tab opened before these became multi-choice kept one choice as text
// Projects page order: pinned first, finished last, then priority (unless the setting says by hand), then due date (if the setting says so; none = last), then the dragged order
const pord = l => {
  const o = S.settings.project_order;
  return [...l].sort((a, b) => !!b.pinned - !!a.pinned || (a.status == "Completed") - (b.status ==
      "Completed") || (o == "hand" ? 0 : pr(a.priority) - pr(b.priority)) ||
    (o == "due" ? (a.due || "~").localeCompare(b.due || "~") : 0) || bySort(
      a, b));
};
const levelOf = x => pord(x.kind == "project" ? T.filter(y => y.kind ==
  "project") : isLoose(x) ? looseItems() : kidsOf(x
.parent)); // the list x sits in
// why x can't sit next to `to` ("" = it can): same kind of list, and nothing the order sorts by first may differ, or x would jump away again
const besideErr = (x, to) => {
  const o = S.settings.project_order;
  return (x.kind == "project") != (to.kind == "project") || !isLoose(to) && x
    .kind != to.kind ? "drop_bad_" + x.kind : !x.pinned != !to.pinned ? "drop_bad_pin" :
    o != "hand" && x.priority != to.priority || o == "due" && x.due != to
    .due ? "drop_bad_" + o : "";
};
async function placeBeside(x, to, after) {
  const par = isLoose(to) ? "" : to
  .parent; // joins to's list (its parent too), right before or after it
  if (x.parent != par && !(par == "" && isLoose(x))) await api("POST",
    "/api/tasks", {
      id: x.id,
      parent: par
    });
  const l = levelOf(to).filter(y => y.id != x.id);
  l.splice(l.indexOf(to) + (after ? 1 : 0), 0, x);
  await api("POST", "/api/tasks/order", {
    ids: l.map(y => y.id)
  });
}
async function moveRow(id, down) {
  const x = T.find(y => y.id == id),
    l = levelOf(x),
    to = l[l.indexOf(x) + (down ? 1 : -1)];
  if (!to) return; // Alt+arrow: one step
  const er = besideErr(x, to);
  if (er) return flash(kt(er), 1);
  const inDetail = $("#detail").contains(document.activeElement);
  try {
    await placeBeside(x, to, down);
  } catch (err) {
    flash(err.message, 1);
  }
  await load();
  $(inDetail ? `#detail [data-kid="${id}"] .lnk` : `[data-row="${id}"]`)
    ?.focus();
}
// clicking an item with children also opens or closes it; the open state is ours, since the redraw replaces the element
function pickClick(e, el) {
  if (el.tagName == "SUMMARY") {
    e.preventDefault();
    const id = el.dataset.pick;
    openT.has(id) ? openT.delete(id) : openT.add(id);
    localStorage.openT = JSON.stringify([...openT]);
  }
  pick(el.dataset.pick);
}

function pick(id) {
  sel = id;
  render();
  if (view != "queue") return;
  for (let y = T.find(z => z.id == id); y; y = T.find(z => z.id == y.parent)) {
    const c = $(
    `.wrap .card[data-id="${y.id}"]`); // a todo has no card of its own: go to its task
    if (c) {
      c.scrollIntoView({
        block: "center",
        behavior: S.settings.animations ? "smooth" : "auto"
      });
      c.classList.add("flashset");
      return;
    }
  }
}
// one search text for queue and board, so it stays when switching views
const searchBox = () =>
  `<div class="srow"><div class="srch ${document.activeElement?.id=="fq"?"wide":""}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg><textarea id="fq" rows="1" role="searchbox" placeholder="${t("search_tasks")}" aria-label="${t("search_tasks")}">${esc(F.q)}</textarea></div></div>`;

function bindSearch() {
  const fq = $("#fq"),
    fit = () => {
      fq.style.height = "auto";
      fq.style.height = fq.scrollHeight + "px";
    }; // a textarea so long text wraps; grow to show every line
  // "wide": a redraw while typing starts the new box wide, so it doesn't grow again on every key
  fit();
  fq.onfocus = fq.ontransitionend = fit;
  fq.onblur = () => fq.parentNode.classList.remove("wide");
  // a redraw mid-IME (Chinese, Japanese, Korean...) drops the unfinished text, so wait for the typed word
  // no oncompositionend property exists, so it needs addEventListener; the box is new each redraw, so no doubles
  fq.addEventListener("compositionend", () => fq.oninput());
  fq.oninput = e => {
    if (e?.isComposing) return;
    F.q = fq.value.replace(/\n/g, " ");
    const c = fq.selectionStart;
    render();
    const n = $("#fq");
    n.focus();
    n.setSelectionRange(c, c);
  }; // redraw replaces the box, so keep typing in the new one
  fq.onkeydown = e => {
    if (e.isComposing) return; // Enter/Escape belong to the IME here
    if (e.key == "Enter") e.preventDefault();
    else if (e.key == "Escape" && fq.value) {
      e.preventDefault();
      fq.value = "";
      fq.oninput();
    }
  };
}
const sl = (id, opts, v) =>
  `<select id="${id}">${opts.map(([a,b])=>`<option value="${esc(a)}" ${a==v?"selected":""}>${esc(b)}</option>`).join("")}</select>`;
// a filter button whose menu ticks any number of options; none ticked = All
const msel = (id, label, cur) =>
  `<button id="${id}" class="${cur.length?"on":""}" aria-haspopup="true">${esc(label)}${cur.length?` (${cur.length})`:""} ▾</button>`;

function multiMenu(anchor, opts, cur, apply, focus) {
  popMenu(anchor, [["", t("all")], ...opts].map(([v, lab]) =>
    `<label class="mchk"><input type="checkbox" value="${esc(v)}" ${(v?cur.includes(v):!cur.length)?"checked":""}> ${esc(lab)}</label>`
    ).join(""));
  const m = $("#pmenu");
  if (!m) return;
  [...m.querySelectorAll("input")].find(b => b.value === focus)?.focus();
  m.onchange = e => {
    const v = e.target.value,
      next = !v ? [] : e.target.checked ? [...cur, v] : cur.filter(x => x !=
        v);
    apply(next); // redraws the page, which closes the menu: open it again on the new button
    multiMenu($("#" + anchor.id), opts, next, apply, v);
  };
}
/* ---------- due dates: days left, and whether the work fits the work hours before them ---------- */
// spare work hours before each item's due date (below 0 = it won't be done in time); items without a due date (their own or a parent's) aren't checked.
// Work goes in order of due date, then priority, children before parents. A parent's estimate covers its children: the larger of the two counts
// (its own estimate minus the time logged on it and everything inside, or what's left of its open children), never both
function workPlan(now = new Date()) {
  const s = S.settings,
    out = {},
    worked = new Map(), // item id -> seconds worked, so each item doesn't go through every record again
    day0 = new Date(now).setHours(0, 0, 0, 0),
    mon = new Date(day0).setDate(new Date(day0).getDate() - (new Date(day0).getDay() + 6) % 7);
  if (!s.plan_check) return out;
  let today = 0,
    week = 0; // hours already worked
  for (const r of R)
    if (!r.plan) {
      const a = +new Date(r.start),
        b = Math.min(r.end ? +new Date(r.end) : +now, +now);
      week += Math.max(0, b - Math.max(a, mon)) / 36e5;
      today += Math.max(0, b - Math.max(a, day0)) / 36e5;
      worked.set(r.item, (worked.get(r.item) || 0) + secsOf(r));
    }
  const cap = due => { // work hours from now until due
    let h = 0,
      wk = s.week_hours - week,
      d = new Date(day0);
    for (let i = 0; d < due && i < 3700; i++) { // Limitation: looks about 10 years ahead at most, enough for any real due date
      if (i && d.getDay() == 1) wk = s.week_hours;
      const next = new Date(d);
      next.setDate(d.getDate() + 1);
      if (s.work_days.includes(d.getDay())) {
        const take = Math.max(0, Math.min((Math.min(next, due) - Math.max(d, now)) / 36e5, i ? s.day_hours : s.day_hours - today, wk));
        h += take;
        wk -= take;
      }
      d = next;
    }
    return h;
  };
  const up = x => T.find(y => y.id == x.parent),
    dueOf = x => x ? x.due || dueOf(up(x)) : "",
    depth = x => up(x) ? 1 + depth(up(x)) : 0;
  const open = x => x.status != "Completed" && !x.crossed,
    memo = new Map(),
    kidsLeft = x => kidsOf(x.id).filter(open).reduce((a, c) => a + left(c), 0),
    left = x => memo.get(x.id) ?? memo.set(x.id, Math.max(Math.max(0, (+x.estimate_min || 0) / 60 - [x, ...allKids(x.id)].reduce((a, y) => a + (worked.get(y.id) || 0), 0) / 3600), kidsLeft(x))).get(x.id); // hours still to do in x and everything inside it
  let need = 0;
  T.filter(open).map(x => ({
      x,
      due: dueOf(x),
      left: left(x) - kidsLeft(x) // only the part the children don't already count
    })).filter(o => o.due)
    .sort((a, b) => a.due.localeCompare(b.due) || pr(a.x.priority) - pr(b.x.priority) || depth(b.x) - depth(a.x))
    .forEach(o => out[o.x.id] = cap(new Date(o.due)) - (need += o.left));
  return out;
}
{ // self-check on made-up data: Monday 09:00, 2h already worked on A; project P (10h) holds A (4h, High) and B (4h), all due Wednesday 00:00
  const keep = [S, T, R],
    it = (id, parent, estimate_min, priority, due = "") => ({id, parent, estimate_min, priority, due, status: "Ready", crossed: ""});
  S = {settings: {plan_check: true, work_days: [1, 2, 3, 4, 5], day_hours: 8, week_hours: 40, priorities: ["Critical", "High", "Medium", "Low", "Lowest"]}};
  T = [it("P", "", 600, "Medium", "2026-12-02T00:00"), it("A", "P", 240, "High"), it("B", "P", 240, "Medium")];
  R = [{item: "A", start: "2026-11-30T01:00", end: "2026-11-30T03:00", plan: ""}];
  const o = workPlan(new Date(2026, 10, 30, 9)); // 6h free today, 8h Tuesday = 14h; A needs 2h, B 4h, P's own part 2h (8h left of 10h, the tasks hold 6h)
  [S, T, R] = keep;
  console.assert(o.A == 12 && o.B == 8 && o.P == 6, "workPlan", o);
}
let planC = null; // worked out once per redraw
// the due date with the days left; red once passed, yellow when close (Settings > Due dates) or when the work hours don't leave enough time
const dueInfo = (x, short) => {
  if (!x.due) return "";
  const d = new Date(x.due),
    date = esc(short ? d.toLocaleDateString(loc(), {
      month: "short",
      day: "numeric"
    }) : fmtDT(x.due));
  if (x.status == "Completed") return short ? `<span title="${esc(fmtDT(x.due))}">${date}</span>` : date;
  const {cls, left, warn} = dueState(x);
  return `<span class="due ${cls}" title="${esc(fmtDT(x.due))}">${date} <small>${left}</small>${warn}</span>`;
};
// days left, its colour class and the ⚠ with why, for an open item with a due date
const dueState = x => {
  const s = S.settings,
    d = new Date(x.due),
    now = new Date(),
    days = Math.round((new Date(d).setHours(0, 0, 0, 0) - new Date(now).setHours(0, 0, 0, 0)) / 864e5),
    past = d < now,
    spare = (planC ??= workPlan())[x.id],
    risk = !past && spare !== undefined && (spare < 0 || s.plan_warn == "risk" && spare < s.risk_hours),
    why = risk && (spare < 0 ? t("plan_late") : t("plan_risk").replace("{h}", Math.round(spare * 10) / 10 + "h")),
    left = past ? (days < 0 ? t(days == -1 ? "due_over_1" : "due_over_n").replace("{n}", -days) : t("due_passed")) :
    days == 0 ? t("due_today") : t(days == 1 ? "due_left_1" : "due_left_n").replace("{n}", days);
  return {
    cls: past ? "late" : risk || s.due_warn_days && days <= s.due_warn_days ? "soon" : "",
    left,
    warn: why ? ` <span role="img" title="${esc(why)}" aria-label="${esc(why)}">⚠</span>` : ""
  };
};
const DUE_NUM = /\d+(\s+\S+|\S*)/; // the number and its unit in "5 days overdue", "还剩15天"
console.assert(["5 days overdue", "还剩15天", "1 day left"].map(v => DUE_NUM.exec(v)[0]).join() == "5 days,15天,1 day", "DUE_NUM");
// the card's right side: the days left in big with the due date under it
const dueBig = x => {
  if (x.status == "Completed" || !x.due) return ""; // a finished card says so in big letters behind it instead
  const {cls, left, warn} = dueState(x),
    m = DUE_NUM.exec(left),
    big = m ? `${left.slice(0, m.index).trim() ? `<i>${left.slice(0, m.index).trim()}</i>` : ""}${m[0]}${left.slice(m.index + m[0].length).trim() ? `<i class="nl">${left.slice(m.index + m[0].length).trim()}</i>` : ""}` : left;
  return `<div class="c-due ${cls}"><b>${big}${warn}</b><small>${t("due_date_label")} ${fmtDT(x.due).split(" · ").map(p => `<span class="nw">${esc(p)}</span>`).join(" · ")}</small></div>`;
};
/* ---------- timeline (planned month, or day) and pinning ---------- */
// "2026-12" = some time that month, "2026-12-15" = that day
const tlText = v => !v ? "" : new Date(v + (v.length == 7 ? "-01" : "") + "T00:00").toLocaleDateString(loc(), v.length == 7 ? {
  year: "numeric",
  month: "short"
} : {
  year: "numeric",
  month: "short",
  day: "numeric"
});
const tlKey = (x, by = "timeline") => (x[by] || "").slice(0, 7) || "none"; // what the month filter matches: the timeline or the due date
const CAL =
  `<svg class="tli" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>`;
const tlShow = v => v ? `<span class="tlv">${CAL}${esc(tlText(v))}</span>` : "";
// month first, the day only if picked; selects, because Firefox has no month input
const tlField = v => {
  const [y, m] = (v || "").split("-"),
    Y = new Date().getFullYear(),
    ys = [...new Set([...Array(6)].map((_, i) => Y - 1 + i).concat(y ? [+y] : []))].sort();
  return `<span class="tlf"><input type="hidden" name="timeline" value="${esc(v || "")}"><select data-tl="m" aria-label="${t("tl_month")}"><option value="">${t("none")}</option>${[...Array(12)].map((_, i) => `<option value="${pad(i + 1)}" ${+m == i + 1 ? "selected" : ""}>${new Date(2000, i, 1).toLocaleDateString(loc(), {month: "long"})}</option>`).join("")}</select><select data-tl="y" aria-label="${t("tl_year")}">${ys.map(n => `<option ${n == (+y || Y) ? "selected" : ""}>${n}</option>`).join("")}</select><select data-tl="d" aria-label="${t("tl_day")}"></select></span>`;
};
// keeps the hidden "timeline" field in step with the three selects; the day list fits the month
function bindTl(el) {
  const [m, y, d] = ["m", "y", "d"].map(k => $(`[data-tl=${k}]`, el)),
    h = $("[name=timeline]", el);
  const draw = day => {
    const n = m.value ? new Date(+y.value, +m.value, 0).getDate() : 0;
    d.innerHTML = `<option value="">${t("tl_whole_month")}</option>${[...Array(n)].map((_, i) => `<option ${+day == i + 1 ? "selected" : ""}>${pad(i + 1)}</option>`).join("")}`;
    y.disabled = d.disabled = !m.value;
    h.value = m.value ? [y.value, m.value, d.value].filter(Boolean).join("-") : "";
  };
  draw(h.value.slice(8));
  el.addEventListener("change", e => e.target.dataset.tl && draw(d.value));
}
const PIN =
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 3h6l-1 6 4 4H6l4-4zM12 13v8"/></svg>`;
// all = always show it (the details panel); elsewhere it only shows on pinned items, where a click unpins
const pinBtn = (x, all) => all || x.pinned ?
  `<button type="button" class="ib pin" data-a="pin" data-id="${x.id}" aria-pressed="${!!x.pinned}" title="${t(x.pinned?"unpin":"pin")}" aria-label="${t(x.pinned?"unpin":"pin")}">${PIN}</button>` : "";
// pinned items go first whatever the order; among them the order still applies
const pinFirst = cmp => (a, b) => !!b.pinned - !!a.pinned || cmp(a, b);
console.assert([{p: 2}, {p: 1, pinned: "1"}, {p: 0}, {p: 3, pinned: "1"}].sort(pinFirst((a, b) => a.p - b.p)).map(o => o.p).join() == "1,3,0,2", "pinFirst");
const byPrio = (a, b) => pr(a.priority) - pr(b.priority) || (a.due || "~")
  .localeCompare(b.due || "~");
async function act(a, id, btn) {
  const x = T.find(y => y.id == id);
  if (a == "edit") edit(x);
  else if (a == "pin") {
    await api("POST", "/api/tasks", {
      id,
      pinned: !x.pinned
    });
    load();
  } else if (a == "del") {
    const n = allKids(id).length,
      k = kname(x.kind),
      txt = key => t(key).replace("{x}", k).replace("{n}", n);
    let ch = "keep";
    if (!n) {
      if (!confirm(txt("confirm_delete"))) return;
    } else if ((ch = S.settings.delete_children) == "ask") {
      const r = await askChildren(txt("del_children_q"));
      if (!r.choice) return;
      ch = r.choice;
      if (r.save) await saveSettings({
        delete_children: ch
      });
    } else if (!confirm(txt(ch == "delete" ? "confirm_delete_all" :
        "confirm_delete_keep"))) return;
    await api("DELETE", `/api/tasks/${id}?children=${ch}`);
    if (sel == id) sel = null;
    load();
  } else if (a == "snz") snoozeMenu(btn, id);
  else if (a == "watch") { // the running item's button stops it; any other starts it there
    const r = running();
    if (r && review().id == r.id) { // stopped: its time waits in the bar; nothing else starts until it is logged or thrown away
      if (r.item != id) flash(t("watch_review_first"), true);
      return $("#watch [name=dur]")?.focus();
    }
    if (r?.item == id) { // Stop: check the time in the bar before it is logged
      keep("WREV", {
        id: r.id,
        at: new Date().toISOString()
      });
      watchBar();
      return $("#watch [name=dur]")?.focus();
    }
    try {
      await api("POST", "/api/timer", {
        item: id
      });
    } catch (er) {
      flash(er.message, true);
    }
    load();
  }
  else if (a == "log") { // the last hour, on the quarter, like + Add time on the Calendar
    const e = new Date(Math.round(Date.now() / 9e5) * 9e5);
    openBlk({
      item: id,
      start: new Date(e - 36e5),
      end: e
    });
  }
  else if (a == "unsnz") {
    await api("POST", "/api/tasks", {
      id,
      snoozed_until: ""
    });
    load();
  } else if (a == "clear") {
    if (clearing) {
      clearTimeout(clearing.timer);
      clearing = null;
    } else clearing = cdStart("clear", async () => {
      clearing = null;
      try {
        await api("POST", "/api/completed/clear");
      } catch (er) {
        flash(er.message, true);
      }
      load();
    });
    render();
  } else if (a ==
    "done") { // first click starts the countdown, a second click within it cancels
    if (pending[id]) {
      clearTimeout(pending[id].timer);
      delete pending[id];
    } else {
      if (T.find(y => y.id == id)?.kind == "todo") confetti(innerWidth / 2, innerHeight / 2);
      else confetti();
      pending[id] = cdStart(id, async () => {
        delete pending[id];
        try {
          await api("POST", "/api/tasks", {
            id,
            status: "Completed"
          });
        } catch (er) {
          flash(er.message, true);
        }
        load();
      });
    }
    render();
  }
}
// paper bits over the whole page: two poppers from the bottom corners, or one small puff at (x, y) for a todo
function confetti(x, y) {
  if (!S.settings.confetti) return; // its own switch, not the system's reduced motion: it was asked for even with Windows animation effects off
  const c = document.createElement("canvas"),
    g = c.getContext("2d"),
    W = c.width = innerWidth,
    H = c.height = innerHeight,
    small = x !== undefined,
    z = {small: .5, medium: 1, big: 1.8}[S.settings.confetti_size] || 1, // the size setting: more bits, larger, flying higher
    COL = ["#ff5c8a", "#ffc93c", "#2bb3f3", "#22a06b", "#8a5cf6", "#ff8a3d"],
    bits = [...Array(Math.round((small ? 36 : 180) * z))].map((_, i) => {
      const side = i % 2 ? 1 : -1, // poppers: odd bits from the left corner, even from the right
        a = small ? Math.random() * Math.PI * 2 : .2 + Math.random() * .5, // popper: angle from straight up, towards the middle
        v = (small ? 2 + Math.random() * 4 : (.025 + Math.random() * .02) * H) * Math.sqrt(z);
      return {
        x: small ? x : side > 0 ? 0 : W,
        y: small ? y : H,
        vx: small ? Math.cos(a) * v : side * Math.sin(a) * v,
        vy: small ? Math.sin(a) * v - 2 : -Math.cos(a) * v,
        r: Math.random() * 6,
        vr: Math.random() * .3 - .15,
        w: (small ? 5 : 8) * Math.sqrt(z),
        h: (small ? 3 : 5) * Math.sqrt(z),
        c: COL[i % COL.length]
      };
    });
  c.className = "confetti";
  c.setAttribute("aria-hidden", "true");
  document.body.append(c);
  const t0 = performance.now(),
    life = small ? 1200 : 3000;
  (function draw(now) {
    const k = (now - t0) / life;
    if (k >= 1) return c.remove();
    g.clearRect(0, 0, W, H);
    g.globalAlpha = Math.min(1, (1 - k) * 3); // fades over the last third
    for (const b of bits) {
      b.vy += small ? .12 : .3;
      b.vx *= .985;
      b.vy *= .985;
      b.x += b.vx;
      b.y += b.vy;
      b.r += b.vr;
      g.save();
      g.translate(b.x, b.y);
      g.rotate(b.r);
      g.scale(1, Math.cos(b.r * 2)); // flips like paper
      g.fillStyle = b.c;
      g.fillRect(-b.w / 2, -b.h / 2, b.w, b.h);
      g.restore();
    }
    requestAnimationFrame(draw);
  })(t0);
}

function askChildren(msg) {
  const d = $("#ask");
  d.returnValue =
  ""; // resolves to {choice:"delete"|"keep"|"" (cancelled), save}
  d.innerHTML =
    `<form method="dialog"><p style="margin-top:0">${esc(msg)}</p><label class="chk"><input type="checkbox" id="askno"> ${t("dont_ask")}</label>
    <div class="dfoot"><button value="">${t("cancel")}</button><button value="keep">${t("del_keep")}</button><button value="delete" class="primary">${t("del_all")}</button></div></form>`;
  d.showModal();
  return new Promise(r => {
    $("form", d).onsubmit = e => r({
      choice: e.submitter?.value || "",
      save: $("#askno").checked
    });
    d.oncancel = () => r({
      choice: ""
    });
  });
} // Escape cancels
// a yes/no question in the page's own window style instead of the browser's confirm(); resolves true for OK
function askOk(msg, ok) {
  const d = $("#ask");
  d.innerHTML =
    `<form method="dialog"><p style="margin-top:0">${esc(msg)}</p><div class="dfoot"><button value="">${t("cancel")}</button><button value="ok" class="primary">${esc(ok)}</button></div></form>`;
  d.showModal();
  return new Promise(r => {
    $("form", d).onsubmit = e => r(e.submitter?.value == "ok");
    d.oncancel = () => r(false);
  });
}

/* ---------- detail drawer ---------- */
function detail() {
  const d = $("#detail"),
    x = sel && T.find(y => y.id == sel);
  document.body.classList.toggle("has-detail", !!x);
  d.classList.toggle("open", !!x);
  if (!x) {
    d.innerHTML = "";
    return;
  }
  const row = (k, v) =>
    `<dt>${t(k)}</dt><dd>${v||`<span class="dim">${t("none")}</span>`}</dd>`;
  const soc = safe(x.client_socials).map(s =>
      `<div>${esc(s.net)}: ${esc(s.handle)}</div>`).join(""),
    par = T.find(y => y.id == x.parent);
  d.innerHTML =
    `<div class="dd-h"><div><h2 class="ttl">${kicon(x.kind)}${emo(x,1)}<span>${esc(fullTitle(x))}</span></h2><div class="chips" style="margin:.2rem 0 0">${chip(esc(kname(x.kind)))}${tip(kt("kind_info_"+x.kind),undefined,0,"structure:set-agile")}${pbadge(x)}${x.type?chip(esc(x.type),"gray"):""}${x.price?payChip(x):""}${snoozed(x)?chip("💤 "+esc(fmtDT(x.snoozed_until)),"zz"):""}</div></div>
    <div class="acts-r">${pinBtn(x,1)}${watchBtn(x)}${doneBtn(x)}<button class="sm" data-dx title="${t("close")}" aria-label="${t("close")}">✕</button></div></div>
  <div class="dsec"><h3>${t("sec_basic")}${tip(t("info_basic"))}</h3><dl class="bi">${basicRows(x).map(([f,v])=>`<dt>${t(f)}</dt><dd class="ir"><button type="button" class="iv" data-ed="${f}" title="${t("click_edit")}">${v||`<span class="dim">${t("none")}</span>`}</button>${f=="parent"&&par?`<button class="sm" data-pick="${par.id}" title="${esc(par.title)}">↗</button>`:""}</dd>`).join("")}</dl></div>
  ${CK[x.kind]?`<div class="dsec"><h3>${t("children")}${x.kind=="task"?tip(kt("info_todos"),undefined,0,"structure:set-todo-order"):tip(kt("info_kids"),undefined,0,"structure:set-porder")}</h3><div class="kids">${(x.kind=="task"?todosOf(x.id):pord(kidsOf(x.id))).map(k=>k.kind=="todo"?`<div>${todoBtn(k,1)}<button class="sm" data-a="edit" data-id="${k.id}">${t("edit")}</button>${watchBtn(k)||`<span class="mdone-sp"></span>`}</div>`:`<div data-kid="${k.id}">${kicon(k.kind)}${emo(k)}<button class="lnk ${k.status=="Completed"?"done":""}" data-pick="${k.id}" title="${kt("kid_hint")}">${esc(k.title)}</button>${chip(t(k.status),"gray")}${GRIP}<button class="sm" data-a="edit" data-id="${k.id}">${t("edit")}</button>${watchBtn(k)||`<span class="mdone-sp"></span>`}${doneBtn(k)||`<span class="mdone-sp"></span>`}</div>`).join("")}</div>
    ${x.kind=="task"?addTodo(x.id):`<button class="sm" data-addkid="${x.id}">+ ${esc(kname(CK[x.kind]))}</button>`}</div>`:""}
  <div class="dsec"><h3>${t("sec_time")}</h3><dl class="bi">${timeRows(x).map(([f,v])=>`<dt>${t(f)}</dt><dd class="ir"><button type="button" class="iv" data-ed="${f}" title="${t("click_edit")}">${v||`<span class="dim">${t("none")}</span>`}</button></dd>`).join("")}${snoozed(x)?row("snoozed_until",esc(fmtDT(x.snoozed_until))):""}<dt>${t("time_spent")}</dt><dd class="ir"><span>${esc(spentTxt(x,1))}</span>${logBtn(x)}</dd>${sessions(x)}</dl></div>
  <div class="dsec"><h3>${t("sec_client")}</h3><dl>${row("client_name",esc(x.client_name))}${row("client_email",x.client_email&&`<a href="mailto:${esc(x.client_email)}">${esc(x.client_email)}</a>`)}
    ${row("socials",soc)}${row("notes",x.notes&&`<div class="pre">${esc(x.notes)}</div>`)}</dl></div>
  ${[...boardsOf(x).map((b,i)=>[bname(b,i),b.photos]).filter(g=>g[1].length),[t("wip_photos"),photosOf(x,"wip_photos"),1]].map(([n,ps,k])=>`<div class="dsec"><h3>${esc(n)}${k?tip(t("info_wip_photos"),undefined,0,"data:set-formats"):""}</h3><div class="pgrid" ${k?'id="wipz"':""}>${ps.map(p=>`<a href="${purl(p)}" target="_blank" ${isPic(p)?"":`data-open="${esc(p)}"`}>${pview(p)}</a>`).join("")}${k?`<label class="addph"><input type="file" multiple accept="${accept()}"><span class="plus" aria-hidden="true">+</span>${t("add_photos")}</label>`:""}</div></div>`).join("")}
  <div class="dsec"><dl>${row("created",esc(fmtDT(x.created)))}${x.status=="Completed"?row("finished_at",esc(fmtDT(x.completed_at))):""}</dl>
  <div class="acts">${doneBtn(x,1)}<button class="sm primary" data-a="edit" data-id="${x.id}">${t("edit")}</button>${snoozeBtns(x)}<button class="sm danger" data-a="del" data-id="${x.id}">${t("delete")}</button></div></div>`;
  dropZone($("#wipz", d), async fs => { // WIP images save at once: they are added while working, not when creating
    const ps = await uploadFiles(fs, m => flash(m, true)),
      y = T.find(z => z.id == x.id) || x;
    if (!ps.length) return;
    try {
      await api("POST", "/api/tasks", {
        id: x.id,
        wip_photos: [...photosOf(y, "wip_photos"), ...ps].join(";")
      });
    } catch (er) {
      flash(er.message, true);
      ps.forEach(dropUpload);
    }
    load();
  });
  d.querySelectorAll(".bi .iv").forEach(b => b.setAttribute("aria-label",
    `${b.parentElement.previousElementSibling.textContent}: ${b.textContent}`
    ));
}
// Basic information shows plain values; clicking one (or Enter on it) opens that field's editor. [field, value shown, editor]
const basicRows = x => {
  const par = T.find(y => y.id == x.parent);
  return [PK[x.kind] && ["parent", par ? esc(par.title) :
      `<span class="dim">${t("parent_none")}</span>`, () =>
      `<select name="parent"><option value="">${t("parent_none")}</option>${T.filter(y=>y.kind==PK[x.kind]).map(y=>`<option value="${y.id}" ${y.id==x.parent?"selected":""}>${esc(y.title)}</option>`).join("")}</select>`
    ],
    ["title", esc(x.title), () =>
      `<input name="title" value="${esc(x.title)}" autocomplete="off">`
    ],
    ["type", esc(x.type), () => sel_("type", withVal(S.settings.types, x
      .type), x.type, 1)],
    ["price", x.price && esc(x.price) + " " + esc(cur(x)), () =>
      `<input name="price" type="number" step="any" min="0" value="${esc(x.price)}">${curSel("currency",cur(x))}`
    ],
    ["paid", payChip(x)], // no editor: one click switches it
    ...x.paid ? [
      ["paid_amount", x.paid_amount && esc(x.paid_amount) + " " + esc(cur(
          x)), () =>
        `<input name="paid_amount" type="number" step="any" min="0" value="${esc(x.paid_amount)}"><span>${esc(cur(x))}</span>`
      ],
      ["paid_time", esc(fmtDT(x.paid_time)), () => dtField("paid_time", x
        .paid_time, "now")],
      ["payment_method", x.payment_method && payIcon(x.payment_method) +
        " " + esc(x.payment_method), () =>
        `${payIcon(x.payment_method)}${sel_("payment_method",withVal(S.settings.payment_methods,x.payment_method),x.payment_method,1)}`
      ]
    ] : [],
    ["status", esc(t(x.status)), () =>
      `<select name="status">${S.statuses.map(s=>`<option value="${s}" ${s==x.status?"selected":""}>${t(s)}</option>`).join("")}</select>`
    ]
  ].filter(Boolean);
};
// the Time section's own click-to-change fields, edited like Basic information
const timeRows = x => [
  ["estimate", esc(x.estimate), () => `<input name="estimate" value="${esc(x.estimate)}" autocomplete="off">`],
  ["due", dueInfo(x), () => dtField("due", x.due, "due")],
  ["timeline", tlShow(x.timeline), () => tlField(x.timeline)]
];
let basicSaving = false;

function editBasic(f) {
  const x = T.find(y => y.id == sel),
    dd = $(`#detail [data-ed="${f}"]`).parentElement,
    lab = dd.previousElementSibling.textContent;
  dd.innerHTML = [...basicRows(x), ...timeRows(x)].find(r => r[0] == f)[2]();
  dd.querySelectorAll("[name]").forEach(c => c.setAttribute("aria-label", c
    .name == "currency" ? t("currency") : lab));
  const back = () => {
    if (dd.isConnected && !basicSaving) {
      detail();
      $(`#detail [data-ed="${f}"]`)?.focus();
    }
  }; // left without a change: show the value again
  dd.onkeydown = e => {
    if (e.key == "Escape") {
      e.stopPropagation();
      dd.querySelectorAll("input").forEach(i => {
        i.value = i.defaultValue;
        i.checked = i.defaultChecked;
      });
      back();
    }
  }; // Escape: put the old value back first (closing the field counts as a change), then leave it; the panel stays
  if (f == "timeline") { // three selects: saved once the focus leaves them all, so month, year and day can be picked in turn
    const h = $("[name=timeline]", dd);
    bindTl($(".tlf", dd));
    dd.addEventListener("focusout", e => {
      if (!dd.contains(e.relatedTarget)) setTimeout(() => dd.isConnected && !basicSaving && (h.value != x.timeline ? saveBasic(f, h.value) : back()));
    });
    return $("select", dd).focus();
  }
  if (f == "paid_time" || f == "due") {
    const dt = $(".dt", dd),
      inp = $("input", dt),
      pop = $(".pop", dt),
      last = inp.value;
    bindDt(dt); // the picker sets a hidden field: save once it closes
    new MutationObserver(() => {
      if (pop.classList.contains("hide")) inp.value != last ? saveBasic(f,
        inp.value) : back();
    }).observe(pop, {
      attributes: true,
      attributeFilter: ["class"]
    });
    return setTimeout(() => $(".dtbtn", dt).click());
  } // after this click, which would otherwise close the calendar straight away
  dd.addEventListener("focusout", e => {
    if (!dd.contains(e.relatedTarget)) setTimeout(back);
  });
  const c = $("[name]", dd);
  c.focus();
  if (c.type == "text") c.select();
  if (c.tagName == "SELECT") try {
    c.showPicker();
  } catch {};
} // a list opens right away
// a changed field saves at once; a refused value (empty title, bad price) shows why and the old value comes back
async function saveBasic(f, v) {
  basicSaving = true;
  const body = {
    id: sel,
    [f]: f == "title" ? v.trim() : v
  };
  if (f == "paid" && !v) body.paid_time =
  ""; // like the edit window: not paid = no paid time
  try {
    await api("POST", "/api/tasks", body);
  } catch (er) {
    flash(er.message, true);
  }
  const a = document.activeElement,
    nx = a?.dataset?.ed || (a?.closest?.("#detail .bi") ? f : "");
  await load();
  basicSaving = false;
  if (nx) $(`#detail [data-ed="${nx}"]`)?.focus();
} // keep the place, also when Tab moved on
$("#detail").onclick = e => {
  const ed = e.target.closest("[data-ed]");
  if (ed) return ed.dataset.ed == "paid" ? saveBasic("paid", !T.find(y => y
    .id == sel).paid) : editBasic(ed.dataset.ed);
  const eo = e.target.closest("[data-emo-of]");
  if (eo) return emoClick(eo);
  const pm = e.target.closest("[data-pm]");
  if (pm) return pmClick(pm);
  const g = e.target.closest("[data-go]");
  if (g) return goSetting(...g.dataset.go.split(":"));
  const pk = e.target.closest("[data-pick]");
  if (pk) return pick(pk.dataset.pick);
  const rc = view == "calendar" && e.target.closest("[data-rec]"),
    rec = rc && R.find(z => z.id == rc.dataset.rec);
  if (rec?.end) { // already on its Calendar: open the record to change or delete it
    e.preventDefault();
    return openBlk(rec);
  }
  const ak =e.target.closest("[data-addkid]");
  if (ak) {
    const x = T.find(y => y.id == ak.dataset.addkid);
    return edit({
      kind: CK[x.kind],
      parent: x.id
    });
  }
  if (e.target.closest("[data-dx]")) {
    sel = null;
    render();
    return;
  }
  const b = e.target.closest("[data-a]");
  if (b) act(b.dataset.a, b.dataset.id, b);
};
$("#detail").onchange = async e => {
  const f = e.target.closest(".bi") && e.target.name;
  if (f && f != "paid_time" && f != "due") saveBasic(f, e.target.type == "checkbox" ? e
    .target.checked : e.target.value);
};

/* ---------- log or plan work (the Calendar, and Log work on cards and in the details panel) ---------- */
// add or change one block: which item, from, to, a note. Saved times are minutes, so an unchanged field is left out to keep its seconds
function openBlk(r) {
  const d = $("#blk"),
    f = $("#bform"),
    s0 = localISO(new Date(r.start)),
    e0 = localISO(new Date(r.end));
  const walk = (l, lv) => l.flatMap(y => [
    [y, lv], ...walk(pord(kidsOf(y.id)), lv + 1)
  ]);
  const items = [...walk(pord(T.filter(y => y.kind == "project")), 0), ...walk(pord(looseItems()), 0)]
    .filter(([y]) => y.status != "Completed" || y.id == r.item);
  const ids = new Map(); // what the search box shows -> item id; a repeated title gets a number
  for (const [y] of items) {
    let v = y.title;
    for (let n = 2; ids.has(v); n++) v = `${y.title} (${n})`;
    ids.set(v, y.id);
  }
  const named = [...ids].map(([v, id]) => [v, T.find(y => y.id == id)]),
    REMIND = ["off", 0, 5, 10, 15, 30, 60, 120, 1440],
    rem0 = r.remind || "30";
  let fresh = false; // true = the title makes a new task instead of picking an existing item
  f.innerHTML = `<div class="dhead"><h2 id="bttl"></h2></div>
  <div class="dbody"><section class="sec">
    <div class="fld"><span>${t("title")}</span><div style="display:flex;gap:.4rem"><div class="cbx"><input name="what" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="blist" value="${esc(named.find(([,y])=>y.id==r.item)?.[0]||"")}" autocomplete="off"><div id="blist" role="listbox" class="hide"></div></div><button type="button" id="bfresh" aria-pressed="false"></button></div><em class="ferr"></em></div>
    <div class="grid" style="margin-top:.7rem"><div class="fld"><span>${t("blk_start")}</span>${dtField("start",s0,"now")}</div>
    <div class="fld"><span>${t("blk_end")}</span>${dtField("end",e0,"now")}<em class="ferr"></em></div></div>
    <label class="fld" id="brem" style="margin-top:.7rem"><span>${t("blk_remind")}</span><select name="remind">${REMIND.map(m=>`<option value="${m}" ${m==rem0?"selected":""}>${m=="off"?t("remind_off"):m?t("remind_before").replace("{t}",fmtDur(m)):t("remind_start")}</option>`).join("")}</select></label>
    <label class="fld" style="margin-top:.7rem"><span>${t("notes")}</span><input name="note" maxlength="500" value="${esc(r.note)}" autocomplete="off"></label>
  </section></div>
  <div class="dfoot">${r.id?`<button type="button" class="danger" id="bdel" style="margin-right:auto">${t("delete")}</button>`:`<button type="button" class="wgo" id="bwatch" style="margin-right:auto">${PLAY}${t("watch_start")}</button>`}<button type="button" id="bcx">${t("cancel")}</button><button class="primary" type="submit">${t("save")}</button></div>`;
  f.querySelectorAll(".dt").forEach(bindDt);
  const E = n => f.elements[n],
    setErr = (n, m) => {
      const fl = E(n).closest(".fld");
      fl.classList.toggle("bad", !!m);
      $(".ferr", fl).textContent = m || "";
    };
  E("what").setAttribute("aria-label", t("title"));
  const fb = $("#bfresh"),
    isPlan = () => r.id && E("start").value == s0 ? !!r.plan : new Date(E("start").value) > new Date(), // like the server: a block that starts after now is planned
    refresh = () => {
      fb.textContent = t(fresh ? "blk_find_work" : "blk_new_work");
      fb.setAttribute("aria-pressed", fresh);
      if (fresh) list(false);
      $("#bttl").textContent = t(r.id ? "blk_edit" : isPlan() ? "blk_plan" : "blk_log");
      $("#brem").classList.toggle("hide", !isPlan());
    };
  fb.onclick = () => {
    fresh = !fresh;
    refresh();
    E("what").focus();
  };
  // the title search: a list in the app's style that stays open while typing; closes on a pick, Escape or leaving the field
  const inp = E("what"),
    bl = $("#blist");
  let hits = [],
    act = -1;
  function list(open) {
    const q = inp.value.trim().toLowerCase();
    hits = named.filter(([v]) => v.toLowerCase().includes(q));
    act = Math.min(act, hits.length - 1);
    bl.innerHTML = hits.map(([v, y], i) => {
      const p = T.find(z => z.id == y.parent);
      return `<div role="option" id="bo${i}" data-i="${i}" aria-selected="${i==act}"><b>${esc(v)}</b><small>${esc(kname(y.kind)+(p?" · "+p.title:""))}</small></div>`;
    }).join("") || `<div class="none">${t("blk_no_match")}</div>`;
    bl.classList.toggle("hide", !open);
    inp.setAttribute("aria-expanded", open);
    act >= 0 && open ? inp.setAttribute("aria-activedescendant", "bo" + act) : inp.removeAttribute("aria-activedescendant");
    $("#bo" + act)?.scrollIntoView({block: "nearest"});
  }
  const choose = i => {
    inp.value = hits[i][0];
    list(false);
  };
  inp.oninput = () => {
    act = 0; // Enter takes the best match
    list(!fresh);
  };
  inp.onclick = () => fresh || list(true);
  inp.onblur = () => list(false);
  bl.onmousedown = e => { // mousedown, before the field loses focus
    e.preventDefault();
    const o = e.target.closest("[data-i]");
    if (o) choose(+o.dataset.i);
  };
  inp.onkeydown = e => {
    if (fresh) return;
    const open = !bl.classList.contains("hide");
    if (e.key == "ArrowDown" || e.key == "ArrowUp") {
      e.preventDefault();
      if (open && hits.length) act = e.key == "ArrowDown" ? (act + 1) % hits.length : (act > 0 ? act : hits.length) - 1;
      list(true);
    } else if (open && e.key == "Enter" && act >= 0) {
      e.preventDefault(); // pick, don't save yet
      choose(act);
    } else if (open && e.key == "Escape") {
      e.preventDefault(); // close the list, not the window
      e.stopPropagation();
      list(false);
    }
  };
  f.onclick = f.onchange = refresh; // the date pickers change their hidden field on a click
  refresh();
  $("#bcx").onclick = () => d.close();
  d.oncancel = e => { // Escape closes an open date picker first
    const o = f.querySelectorAll(".dt .pop:not(.hide)");
    if (o.length) {
      e.preventDefault();
      o.forEach(p => p.classList.add("hide"));
    }
  };
  if (!r.id) $("#bwatch").onclick = async () => { // instead of typing the times: time it from now
    const what = E("what").value.trim(),
      ok = fresh ? !!what : ids.has(what);
    setErr("what", ok ? "" : t(fresh ? "err_title_required" : "err_invalid_item"));
    if (!ok) return;
    try {
      const id = fresh ? (await api("POST", "/api/tasks", {
        kind: "task",
        title: what
      })).id : ids.get(what);
      d.close();
      if (running()?.item != id) globalThis.act("watch", id); // the page's act(): the title list's index here is also called act
    } catch (er) {
      flash(er.message, true);
    }
  };
  if (r.id) $("#bdel").onclick = async () => {
    if (!confirm(t("confirm_delete_time"))) return;
    try {
      await api("DELETE", "/api/records/" + r.id);
    } catch (er) {
      flash(er.message, true);
    }
    d.close();
    load();
  };
  f.onsubmit = async e => {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(f));
    const what = v.what.trim(),
      ok = fresh ? !!what : ids.has(what);
    setErr("what", ok ? "" : t(fresh ? "err_title_required" : "err_invalid_item"));
    setErr("end", v.start && v.end > v.start ? "" : t("err_invalid_time_record"));
    if (!ok || !(v.start && v.end > v.start)) return;
    const body = {
      id: r.id,
      item: ids.get(what), // the field is "what": one named "item" would hide form.elements.item()
      note: v.note
    };
    if (!r.id || v.start != s0) body.start = v.start;
    if (!r.id || v.end != e0) body.end = v.end;
    if (isPlan()) body.remind = v.remind;
    try {
      if (fresh) body.item = (await api("POST", "/api/tasks", {
        kind: "task",
        title: what
      })).id;
      await api("POST", "/api/records", body);
      d.close();
      load();
    } catch (er) {
      flash(er.message, true);
    }
  };
  d.showModal();
  E("what").focus();
}

/* ---------- add / edit dialog ---------- */
function edit(x = {}) {
  const kind = x.kind || "task",
    lite = kind == "todo" && !x.id ? "hide" : "",
    s = S.settings,
    st = {
      files: {
        wip_photos: photosOf(x, "wip_photos")
      },
      boards: boardsOf(x),
      socials: safe(x.client_socials),
      up: Promise.resolve(),
      fresh: new Set(),
      saved: false,
      dirty: false
    };
  const startable = !x.id || x.status == "Waitlist" || x.status ==
  "Ready"; // tasks already in WIP or Completed move on the board
  const f = $("#form"),
    E = n => f.elements[n],
    curP = s.priorities.includes(x.priority) ? x.priority : s.default_priority;
  const pfield = k =>
    `<div class="fld"><span>${t(k)} ${tip(t("info_"+k),undefined,0,"data:set-formats")}</span><div class="phrow" id="pz-${k}"><div class="thumbs"></div><label class="addph"><input type="file" multiple accept="${accept()}"><span class="plus" aria-hidden="true">+</span>${t("add_photos")}</label></div></div>`;
  f.innerHTML =
    `<div class="dhead"><h2>${t(x.id?"edit_item":"new_item").replace("{x}",esc(kname(kind)))}</h2>
    <span><input type="hidden" name="priority" value="${esc(curP)}"><button type="button" class="pickp" id="pickp" title="${t("priority")}"></button>
    ${tip(kt("kind_info_"+kind),"khelp",1,"structure:set-agile")}</span></div>
  <div class="dbody">
  <section class="sec"><h3>${t("sec_title")}${tip(t("info_title"),undefined,0,"fields:tg-title")}</h3><div class="fld"><div class="inl">${s.emoji?`<input type="hidden" name="emoji" value="${esc(x.emoji)}"><button type="button" id="pickemo" class="emob" title="${t("emoji_pick")}" aria-label="${t("emoji_pick")}"></button>`:""}<input name="title" value="${esc(x.title)}" autocomplete="off" aria-label="${t("title")}"></div><em class="ferr"></em></div>
    ${PK[kind]?`<label class="fld"><span>${t("parent")} (${esc(kname(PK[kind]))})</span><select name="parent"><option value="">${t("parent_none")}</option>${T.filter(y=>y.kind==PK[kind]).map(y=>`<option value="${y.id}" ${y.id==x.parent?"selected":""}>${esc(y.title)}</option>`).join("")}</select></label>`:""}</section>
  <section class="sec ${lite}"><h3>${t("sec_basic")}</h3><div class="grid">
    <div class="fld"><span>${t("type")} ${tip(t("info_type"),undefined,0,"fields:tg-types")}</span>${sel_("type",withVal(s.types,x.type),x.type,1)}</div>
    <div class="fld"><span>${t("price")} ${tip(t("info_price"),undefined,1,"payments:scur")}</span><div class="inl"><input name="price" type="number" step="any" min="0" value="${esc(x.price)}">${curSel("currency",cur(x))}</div><em class="ferr"></em></div></div>
    ${startable?`<div class="fld" style="margin-top:.7rem"><span>${t("start_in")} ${tip(t("start_help")+(s.paid_ready?" "+kt("start_help_paid"):""),"shelp",0,"newtask:set-ready")}</span>
      <select name="status" aria-label="${t("start_in")}">${x.id?"":`<option value=""></option>`}${["Waitlist","Ready"].map(v=>`<option value="${v}" ${v==x.status?"selected":""}>${t(v)}</option>`).join("")}</select></div>`:""}
    <div class="chkrow" style="margin-top:.7rem"><label class="chk" style="margin-top:0"><input type="checkbox" name="paid" ${x.paid?"checked":""}> ${t("paid")}</label>${tip(kt(s.paid_ready?"info_paid_ready":"info_paid"),undefined,0,"newtask:set-paid-ready")}</div>
    <div id="pbox" class="grid ${x.paid?"":"hide"}"><label class="fld"><span>${t("paid_amount")}</span><input name="paid_amount" type="number" step="any" min="0" value="${esc(x.paid_amount)}"></label>
    <div class="fld"><span>${t("paid_time")}</span>${dtField("paid_time",x.paid_time,"now")}</div>
    <div class="fld"><span>${t("payment_method")} ${tip(t("info_pay_method"),undefined,0,"payments:tg-pay")}</span><div class="psel"><span id="picon"></span>${sel_("payment_method",withVal(s.payment_methods,x.payment_method),x.payment_method,1)}</div></div></div></section>
  <section class="sec"><h3>${t("sec_time")}</h3><div class="grid">
    <label class="fld ${lite}"><span>${t("estimate")}</span><input name="estimate" value="${esc(x.estimate)}" placeholder="${esc(t("estimate_hint"))}" autocomplete="off"><small class="hint" id="esthint">${t("estimate_hint")}</small><em class="ferr"></em></label>
    <div class="fld"><span>${t("due")} ${tip(t("info_due"),undefined,1,"newtask:sdt")}</span>${dtField("due",x.due,"due")}</div>
    <div class="fld"><span>${t("timeline")} ${tip(t("info_timeline"))}</span>${tlField(x.timeline)}</div></div></section>
  <section class="sec ${lite}"><h3>${t("sec_client")}</h3><div class="grid">
    <label class="fld"><span>${t("client_name")}</span><input name="client_name" value="${esc(x.client_name)}"></label>
    <label class="fld"><span>${t("client_email")}</span><input name="client_email" type="email" inputmode="email" placeholder="${t("email_placeholder")}" value="${esc(x.client_email)}"><em class="ferr"></em></label></div>
    <div class="fld"><span>${t("socials")} ${tip(t("info_socials"),undefined,0,"fields:tg-socials")}</span><div id="soc"></div><button type="button" id="addsoc">${t("add_social")}</button></div>
    <div class="fld"><span>${t("notes")} ${tip(kt("info_notes"),undefined,0,"shortcuts:sc-save_task")}</span><textarea name="notes" rows="4" aria-label="${t("notes")}">${esc(x.notes)}</textarea></div>
    <div class="fld"><span>${t("photos")} ${tip(t("info_photos"),undefined,0,"data:set-boards")} <button type="button" class="sm addbrd" id="addboard" title="${t("add_board")}" aria-label="${t("add_board")}">+</button></span><div id="boards"></div></div>
    ${x.id?pfield("wip_photos"):""}<div id="perr"></div></section>
  </div>
  <div class="dfoot"><button type="button" id="cx">${t("cancel")}</button><button class="primary" type="submit">${t("save")}</button></div>`;
  [
    ["type", "type"],
    ["price", "price"],
    ["currency", "currency"],
    ["payment_method", "payment_method"]
  ].forEach(([n, k]) => E(n).setAttribute("aria-label", t(k)));
  const setErr = (n, m) => {
    const fl = E(n).closest(".fld");
    fl.classList.toggle("bad", !!m);
    $(".ferr", fl).textContent = m || "";
  };
  const drawSoc = () => {
    $("#soc").innerHTML = st.socials.map((r, i) =>
      `<div class="srow">${sel_("net"+i,withVal(s.socials,r.net),r.net)}<input name="h${i}" value="${esc(r.handle)}"><button type="button" data-rm="${i}">×</button></div>`
      ).join("");
    $("#soc").querySelectorAll("[data-rm]").forEach(b => b.onclick = () => {
      sync();
      st.socials.splice(+b.dataset.rm, 1);
      st.dirty = true;
      drawSoc();
    });
  };
  const sync = () => st.socials = st.socials.map((_, i) => ({
    net: E("net" + i).value,
    handle: E("h" + i).value
  }));
  const thumbs = (el, list) => {
    el.innerHTML = list.map((p, i) =>
      `<span class="th">${pview(p)}<button type="button" data-rp="${i}" title="${t("remove")}">×</button></span>`
      ).join("");
    el.querySelectorAll("[data-rp]").forEach(b => b.onclick = () => {
      const [p] = list.splice(+b.dataset.rp, 1);
      if (st.fresh.delete(p)) dropUpload(p);
      thumbs(el, list);
    });
  };
  // files dropped or picked into a list: uploaded one after another, shown as they land
  const photoZone = (zone, list, done) => dropZone(zone, fs => {
    $("#perr").textContent = "";
    st.up = st.up.then(async () => {
      const ps = await uploadFiles(fs, m => $("#perr").textContent = m);
      list.push(...ps);
      ps.forEach(p => st.fresh.add(p));
      done();
    });
  });
  const moveBoard = (from, to) => {
    if (to < 0 || to >= st.boards.length || to == from) return;
    st.boards.splice(to, 0, ...st.boards.splice(from, 1));
    st.dirty = true;
    drawBoards();
    $(`#boards [data-bi="${to}"] .bname`).focus();
  };
  // reference boards: rename by clicking the name, drag the grip (or Alt+arrows in the name) to reorder
  const drawBoards = () => {
    $("#boards").innerHTML = st.boards.map((b, i) =>
      `<div class="brd" data-bi="${i}"><div class="brd-h"><span class="bgrip" draggable="true" title="${t("drag_board")}">${GRIP}</span><input class="bname" value="${esc(b.name)}" placeholder="${esc(bname({}, i))}" maxlength="40" autocomplete="off" aria-label="${t("board_name")}">${st.boards.length > 1 ? `<button type="button" class="sm" data-rb title="${t("remove_board")}" aria-label="${t("remove_board")}">×</button>` : ""}</div><div class="phrow"><div class="thumbs"></div><label class="addph"><input type="file" multiple accept="${accept()}"><span class="plus" aria-hidden="true">+</span>${t("add_photos")}</label></div></div>`
      ).join("");
    $("#addboard").hidden = st.boards.length >= s.ref_boards_max;
    $("#boards").querySelectorAll(".brd").forEach(row => {
      const i = +row.dataset.bi,
        b = st.boards[i],
        th = $(".thumbs", row);
      thumbs(th, b.photos);
      photoZone($(".phrow", row), b.photos, () => th.isConnected ? thumbs(th, b.photos) : drawBoards());
      $(".bname", row).oninput = e => b.name = e.target.value;
      $(".bname", row).onkeydown = e => {
        const c = combo(e);
        if (c == s.shortcuts.move_up || c == s.shortcuts.move_down) {
          e.preventDefault();
          moveBoard(i, i + (c == s.shortcuts.move_up ? -1 : 1));
        }
      };
      const rm = $("[data-rb]", row);
      if (rm) rm.onclick = () => {
        if (b.photos.length && !confirm(t("confirm_remove_board"))) return;
        b.photos.forEach(p => st.fresh.delete(p) && dropUpload(p));
        st.boards.splice(i, 1);
        st.dirty = true;
        drawBoards();
      };
      $(".bgrip", row).ondragstart = e => {
        e.dataTransfer.setData("text/x-board", i);
        e.dataTransfer.setDragImage(row, 0, 0);
      };
      row.ondragover = e => e.dataTransfer.types.includes("text/x-board") && e.preventDefault();
      row.ondrop = e => {
        if (!e.dataTransfer.types.includes("text/x-board")) return;
        e.preventDefault();
        moveBoard(+e.dataTransfer.getData("text/x-board"), i);
      };
    });
  };
  const showAuto = () => {
    const o = f.querySelector('select[name=status] option[value=""]');
    if (o) o.textContent =
      `${t("start_auto")} (${t(s.ready_priorities.includes(E("priority").value)||s.paid_ready&&E("paid").checked?"Ready":"Waitlist")})`;
  };
  const showP = () => {
    $("#pickp").innerHTML = pbars(E("priority").value) + esc(t(E("priority")
      .value)) + ' <small>▾</small>';
    showAuto();
  };
  const showPay = () => $("#picon").innerHTML = payIcon(E("payment_method")
    .value);
  E("payment_method").onchange = showPay;
  showPay();
  f.onclick = e => {
    const g = e.target.closest("[data-go]");
    if (!g || st.dirty && !confirm(t("confirm_leave_task"))) return;
    $("#dlg").close();
    goSetting(...g.dataset.go.split(":"));
  };
  const showEmo = () => {
    const v = E("emoji").value;
    $("#pickemo").innerHTML = v ? esc(v) : SMILE;
    $("#pickemo").classList.toggle("empty", !v);
  };
  if (s.emoji) {
    showEmo();
    $("#pickemo").onclick = () => emojiMenu($("#pickemo"), E("emoji").value,
      v => {
        E("emoji").value = v;
        st.dirty = true;
        showEmo();
      });
  }
  $("#pickp").onclick = () => prioMenu($("#pickp"), E("priority").value, p => {
    E("priority").value = p;
    st.dirty = true;
    showP();
  });
  showP();
  drawSoc();
  f.querySelectorAll(".dt").forEach(bindDt);
  bindTl($(".tlf", f));
  $("#addsoc").onclick = () => {
    sync();
    st.socials.push({
      net: s.socials[0] || "",
      handle: ""
    });
    drawSoc();
  };
  E("paid").onchange = () => {
    $("#pbox").classList.toggle("hide", !E("paid").checked);
    showAuto();
  };
  f.onkeydown = e => {
    const c = combo(e),
      k = s.shortcuts,
      el = e.target;
    if (c == k.save_task) {
      e.preventDefault();
      el.blur?.();
      f.requestSubmit();
      return;
    } // blur first so the field's change (e.g. estimate) is applied
    const field = el.matches("input,select") || el.matches("textarea") && c !=
      "Enter"; // plain Enter in notes is a new line
    if (field && (c == k.finish_field || e.key == "Enter")) {
      e.preventDefault();
      if (c == k.finish_field) el.blur();
    }
  }; // Enter never submits the form on its own
  f.oninput = e => {
    st.dirty = true;
    if (e.target.name && e.target.closest(".fld") && $(".ferr", e.target
        .closest(".fld"))) setErr(e.target.name, "");
  };
  const est = E("estimate"),
    normEst = () => {
      const m = parseDur(est.value);
      est.value = fmtDur(m);
    };
  est.oninput = () => {
    try {
      const m = parseDur(est.value),
        n = secNote(est.value);
      $("#esthint").textContent = m === "" ? t("estimate_hint") : "→ " +
        fmtDur(m) + (n && " · " + n);
    } catch {
      $("#esthint").textContent = ""
    };
  };
  est.onchange = () => {
    try {
      const n = secNote(est.value);
      normEst();
      setErr("estimate", "");
      $("#esthint").textContent = n || t("estimate_hint");
    } catch {
      setErr("estimate", t("err_invalid_estimate"))
    };
  }; // the note stays after the value is tidied, so the dropped number isn't missed
  Object.keys(st.files).filter(k => $("#pz-" + k)).forEach(k => {
    const th = $(`#pz-${k} .thumbs`);
    thumbs(th, st.files[k]);
    photoZone($("#pz-" + k), st.files[k], () => thumbs(th, st.files[k]));
  });
  drawBoards();
  $("#addboard").onclick = () => {
    st.boards.push({name: "", photos: []});
    st.dirty = true;
    drawBoards();
    $("#boards .brd:last-child .bname").focus();
  };
  $("#cx").onclick = () => $("#dlg").close();
  // a click on the dark area around the window closes it like Cancel, after asking if something was changed; a press that started inside (selecting text) doesn't count
  const out = e => {
    const d = $("#dlg"),
      r = d.getBoundingClientRect();
    return e.target == d && (e.clientX < r.left || e.clientX > r.right || e
      .clientY < r.top || e.clientY > r.bottom);
  };
  let downOut = false;
  $("#dlg").onpointerdown = e => {
    downOut = out(e);
  }; // braces: a handler that returns false cancels the press, and no field could be clicked
  $("#dlg").onclick = e => {
    if (downOut && out(e) && (!st.dirty || confirm(t("confirm_leave_task"))))
      $("#dlg").close();
  };
  $("#dlg").onclose = () => {
    if (!st.saved) st.fresh.forEach(dropUpload);
  }; // cancelled: don't leave this session's uploads behind
  f.onsubmit = async e => {
    e.preventDefault();
    sync();
    let bad = null;
    const need = (n, ok, k) => {
      if (!ok) {
        setErr(n, t(k));
        bad ??= n;
      }
    };
    need("title", E("title").value.trim(), "err_title_required");
    const em = E("client_email").value.trim();
    need("client_email", !em || EMAIL_RE.test(em), "err_invalid_email");
    need("price", !E("price").value || +E("price").value >= 0,
      "err_invalid_price");
    try {
      normEst();
    } catch {
      need("estimate", false, "err_invalid_estimate")
    };
    if (bad) return E(bad).focus();
    await st.up; // don't save while a photo is still uploading
    const d = Object.fromEntries(new FormData(f));
    const body = {
      id: x.id,
      kind,
      parent: d.parent || "",
      title: d.title.trim(),
      type: d.type,
      priority: d.priority,
      price: d.price,
      currency: d.currency,
      paid: !!d.paid,
      paid_amount: d.paid_amount || "",
      paid_time: d.paid ? d.paid_time : "",
      payment_method: d.paid ? d.payment_method : "",
      estimate: d.estimate,
      due: d.due,
      timeline: d.timeline,
      client_name: d.client_name,
      client_email: em,
      client_socials: st.socials.filter(r => r.handle),
      notes: d.notes,
      photos: st.boards.map(b => b.photos.join(";")).join("|"),
      boards: st.boards.map(b => b.name.trim()),
      wip_photos: st.files.wip_photos.join(";")
    };
    if (s.emoji) body.emoji = d
    .emoji; // setting off: the field isn't shown, so the saved emoji stays
    if (d.status && d.status != x.status) body.status = d
    .status; // left on Automatic: the server picks by priority; unchanged: a snoozed task stays snoozed
    try {
      await api("POST", "/api/tasks", body);
      st.saved = true;
      $("#dlg").close();
      load();
    } catch (er) {
      $("#perr").textContent = er.message;
    }
  };
  $("#dlg").showModal();
  E("title").focus();
}

// loose match like most apps: each word of the query appears with its letters in order, gaps allowed ("pay meth", "pymt" find "Payment methods")
const fuzzy = (q, s) => {
  s = s.toLowerCase();
  return q.toLowerCase().split(/\s+/).filter(Boolean).every(w => {
    let i = 0;
    for (const c of s)
      if (c == w[i]) i++;
    return i >= w.length;
  });
};
console.assert(fuzzy("pay meth", "Payment methods") && fuzzy("PYMT",
  "payment") && fuzzy("", "x") && !fuzzy("xyz", "Theme") && !fuzzy("emeht",
    "Theme"), "fuzzy");
// each query word loosely matches one word of the task, so letters spread across long notes don't count as a hit
const findTask = (q, x) => {
  const h = [fullTitle(x), x.title, x.type, x.priority, t(x.priority), t(x.status), x
    .client_name, x.client_email, x.payment_method, x.notes, ...safe(x
      .client_socials).map(r => r.net + " " + r.handle)
  ].join(" ").toLowerCase().split(/\s+/);
  return q.split(/\s+/).filter(Boolean).every(w => h.some(v => fuzzy(w, v)));
};

function flash(msg, bad) {
  const el = $("#toast");
  el.textContent = msg;
  el.classList.toggle("bad", !!bad);
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), bad ? 4000 : 1600);
}
let saving = Promise.resolve();

function saveSettings(
patch) { // every setting saves as soon as it changes; saves go out one after another so the page never shows a stale copy
  // patch may be a function of the current settings: it runs when its turn comes, so it builds on the saves queued before it
  return saving = saving.then(async () => {
    try {
      S.settings = await api("POST", "/api/settings", typeof patch ==
        "function" ? patch(S.settings) : patch);
      flash(t("saved"));
    } catch (er) {
      flash(er.message, true);
      await load();
    } // show the problem, then fall back to what the server really has
  });
}
// leaving the page while a Mark done or Clear countdown runs finishes it, as if the countdown had ended
addEventListener("pagehide", () => {
  Object.keys(pending).forEach(id => fetch("/api/tasks", {
    method: "POST",
    body: JSON.stringify({
      id,
      status: "Completed"
    }),
    keepalive: true
  }));
  if (clearing) fetch("/api/completed/clear", {
    method: "POST",
    keepalive: true
  });
});
// tell the server this page is open; it stops itself once every PupQueue page is closed
const TAB = Math.random().toString(36).slice(2, 12),
  ping = () => fetch("/api/ping", {
    method: "POST",
    body: TAB
  }).catch(() => {});
ping();
setInterval(ping, 20000);
addEventListener("pageshow", e => e.persisted && ping()); // back from the browser's page cache
addEventListener("pagehide", () => navigator.sendBeacon("/api/bye", TAB)); // after the countdown requests above
let toastTimer;
document.addEventListener("DOMContentLoaded", load);
