/* ---------- settings ---------- */
const PARTS = ["type", "social", "title", "price", "paid"];
let stab = localStorage.stab || "calendars",
  rolled = stab,
  importNote = null,
  sq = ""; // sq = settings search text, kept while the page redraws
let jumpTo = location.hash.slice(1).split(
":"); // "#category:element id" from an info link on another page
if (jumpTo.length == 2) {
  stab = rolled = localStorage.stab = jumpTo[0];
  history.replaceState(null, "", "/settings");
} else jumpTo = null;
/* a list shown as removable, renamable, draggable tags; with `allowed` it is a fixed set of parts to pick from */
function tagEditor(el, {
  items,
  save,
  allowed
}) {
  let list = [...items],
    drag = null;
  const locked = v => allowed && v ==
  "title"; // the title part can't be removed
  const has = (v, except) => list.some((x, i) => i !== except && x
  .toLowerCase() == v.toLowerCase());
  const commit = ren => save([...list],
  ren); // ren = {from,to} when a tag was renamed
  const draw = () => {
    const rest = allowed ? allowed.filter(v => !list.includes(v)) : [];
    el.innerHTML = list.map((v, i) =>
        `<span class="tg ${locked(v)?"locked":""}" draggable="true" data-i="${i}"><span class="tgt" ${allowed?"":`title="${t("edit")}"`}>${allowed?t("part_"+v):esc(v)}</span>${locked(v)?"":`<button type="button" class="tgx" data-x="${i}" title="${t("remove")}" aria-label="${t("remove")}">×</button>`}</span>`
        ).join("") +
      (allowed ? (rest.length ?
          `<select class="tgsel"><option value="">${t("part_add")}</option>${rest.map(v=>`<option value="${v}">${t("part_"+v)}</option>`).join("")}</select>` :
          "") :
        `<input class="tgin" maxlength="40" placeholder="${t("tag_add")}" aria-label="${t("tag_add")}">`
        );
  };
  const add = v => {
    v = v.trim();
    if (!v || has(v)) return false;
    list.push(v);
    commit();
    return true;
  };
  const rename = (span, i) => {
    const chip = span.closest(".tg"),
      inp = document.createElement("input");
    chip.draggable = false; // a draggable parent blocks selecting text
    inp.className = "tgedit";
    inp.maxLength = 40;
    inp.value = list[i];
    span.replaceWith(inp);
    inp.focus();
    inp.select();
    let done = false;
    const finish = ok => {
      if (done) return;
      done = true;
      const v = inp.value.trim();
      if (ok && v && v !== list[i] && !has(v, i)) {
        const from = list[i];
        list[i] = v;
        commit({
          from,
          to: v
        });
      }
      draw();
    };
    inp.onkeydown = e => {
      if (e.key == "Enter") {
        e.preventDefault();
        finish(true);
      } else if (e.key == "Escape") {
        e.preventDefault();
        e.stopPropagation();
        finish(false);
      }
    };
    inp.onblur = () => finish(true);
  };
  el.onkeydown = e => {
    if (e.target.matches(".tgin") && (e.key == "Enter" || combo(e) == S
        .settings.shortcuts.add_tag)) {
      e.preventDefault();
      const v = e.target.value;
      e.target.value = "";
      if (add(v)) {
        draw();
        $(".tgin", el).focus();
      }
    }
  };
  el.addEventListener("focusout", e => {
    if (e.target.matches(".tgin") && e.target.value.trim()) {
      const v = e.target.value;
      e.target.value = "";
      if (add(v)) draw();
    }
  }); // text typed but not confirmed is kept
  el.onchange = e => {
    if (e.target.matches(".tgsel") && e.target.value) {
      list.push(e.target.value);
      commit();
      draw();
    }
  };
  el.onclick = e => {
    const x = e.target.closest("[data-x]");
    if (x) {
      list.splice(+x.dataset.x, 1);
      commit();
      draw();
      return;
    }
    const tt = e.target.closest(".tgt");
    if (tt && !allowed) rename(tt, +tt.closest(".tg").dataset.i);
  };
  el.ondragstart = e => {
    const c = e.target.closest(".tg");
    if (!c) return;
    drag = +c.dataset.i;
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", String(drag));
  };
  el.ondragover = e => {
    const c = e.target.closest(".tg");
    if (drag === null || !c) return;
    e.preventDefault();
    el.querySelectorAll(".over").forEach(o => o.classList.remove("over"));
    c.classList.add("over");
  };
  el.ondrop = e => {
    const c = e.target.closest(".tg");
    if (drag === null || !c) return;
    e.preventDefault();
    const j = +c.dataset.i;
    if (j !== drag) {
      const [v] = list.splice(drag, 1);
      list.splice(j, 0, v);
      commit();
    }
    drag = null;
    draw();
  };
  el.ondragend = () => {
    drag = null;
    draw();
  };
  draw();
}
async function iconURL(
file) { // shrink to a 64px square so the icon fits in settings.json
  const img = await createImageBitmap(file),
    n = 64,
    k = Math.min(n / img.width, n / img.height),
    c = document.createElement("canvas");
  c.width = c.height = n;
  c.getContext("2d").drawImage(img, (n - img.width * k) / 2, (n - img.height *
    k) / 2, img.width * k, img.height * k);
  for (const q of [1, .85, .6, .35]) {
    const u = q == 1 ? c.toDataURL("image/png") : c.toDataURL("image/webp",
    q);
    if (u.startsWith("data:image/") && u.length <= 20000) return u;
  } // 20000 = the server's ICON_MAX; detailed pictures don't fit as png
  throw 0;
}

function page(m) {
  sel = null;
  const s = S.settings,
    fp = S.finished_photos;
  const opt = (v, l, cur_) =>
    `<option value="${esc(v)}" ${v==cur_?"selected":""}>${esc(l)}</option>`;
  const card = (title, body, hint) =>
    `<div class="settings"><h3>${title}${hint?tip(hint):""}</h3>${body}</div>`;
  const tipChk = (id, on, label, hint) =>
    `<div class="chkrow"><label class="chk"><input type="checkbox" id="${id}" ${on?"checked":""} aria-describedby="${id}-tip"> ${label}</label>${tip(hint,id+"-tip")}</div>`; // the checkbox is described by the hint too
  const pane = { // the order here is the order of the list: Calendars first, so linking Google Calendar is easy to find
    calendars: () => card(t("google_calendar"), googleCard(), t("google_hint")),
    display: () => card(t("theme"),
        `<select id="sth" aria-label="${t("theme")}">${["auto","light","dark"].map(v=>opt(v,t("theme_"+v),s.theme)).join("")}</select>`
        ) +
      card(t("kind_colors"),
        `<div id="set-kcol">${KINDS.map(k=>`<label class="chk">${kicon(k)} <input type="color" data-kc="${k}" value="${s.kind_colors[k]}"> ${esc(kname(k))}</label>`).join("")}</div>`,
        kt("kind_colors_hint")) +
      card(t("emoji"), tipChk("set-emoji", s.emoji, t("emoji_on"), t(
        "emoji_hint"))) +
      card(t("wip_on_cards"), tipChk("set-wipcards", s.wip_on_cards, t(
        "wip_on_cards_on"), t("wip_on_cards_hint"))),
    animations: () => card(t("animations"), tipChk("set-anim", s.animations, t(
        "animations_on"), t("animations_hint"))) +
      card(t("confetti"), tipChk("set-confetti", s.confetti, t("confetti_on"), t("confetti_hint")) +
        `<label class="chk">${t("confetti_size")} <select id="set-csize">${["small","medium","big"].map(v=>opt(v,t("confetti_"+v),s.confetti_size)).join("")}</select></label>`),
    structure: () => card(t("agile"), tipChk("set-agile", s.agile, t(
        "agile_on"), t("agile_hint"))) +
      card(t("project_order"),
        `<select id="set-porder" aria-label="${t("project_order")}">${["due","priority","hand"].map(v=>opt(v,t("project_order_"+v),s.project_order)).join("")}</select>`,
        kt("project_order_hint")) +
      card(kt("todo_done_last"), tipChk("set-todo-order", s.todo_done_last,
        kt("todo_done_last_on"), kt("todo_done_last_hint"))) +
      card(t("delete_children"),
        `<select id="set-delch" aria-label="${t("delete_children")}">${["ask","delete","keep"].map(v=>opt(v,t("delete_children_"+v),s.delete_children)).join("")}</select>`
        ),
    board: () => card(t("completed_limit"),
        `<input id="set-completed" type="number" min="1" max="500" step="1" value="${s.completed_limit}" aria-label="${t("completed_limit")}">`,
        t("completed_limit_hint")) +
      card(t("completed_auto_clear"),
        `<input id="set-autoclear" type="number" min="0" max="10000" step="1" value="${s.completed_auto_clear}" aria-label="${t("completed_auto_clear")}"><p class="note">${t("completed_auto_clear_hint")}</p><button type="button" class="sm danger" id="clrdone">${t("clear_completed")}</button>`
        ) +
      card(kt("todos_on_board"), tipChk("set-todos", s.todos_on_board, kt(
        "todos_on_board_on"), kt("todos_on_board_hint"))),
    calendar: () => card(t("records_to_wip"), tipChk("set-rwip", s.records_to_wip, t(
        "records_to_wip_on"), kt("records_to_wip_hint"))),
    due: () => card(t("due_warn_days"),
        `<input id="set-duewarn" type="number" min="0" max="365" step="1" value="${s.due_warn_days}" aria-label="${t("due_warn_days")}"><p class="note">${t("due_warn_days_hint")}</p>`) +
      card(t("plan_check"), tipChk("set-plan", s.plan_check, t("plan_check_on"), t("plan_check_hint")) +
        `<label>${t("work_days")}</label><div id="set-wdays">${[1,2,3,4,5,6,0].map(d=>`<label class="chk"><input type="checkbox" data-wd="${d}" ${s.work_days.includes(d)?"checked":""}> ${esc(new Date(2026,0,4+d).toLocaleDateString(loc(),{weekday:"short"}))}</label>`).join("")}</div>
        <label for="set-dayh">${t("day_hours")}</label><input id="set-dayh" type="number" min="0.1" max="24" step="0.5" value="${s.day_hours}">
        <label for="set-weekh">${t("week_hours")}</label><input id="set-weekh" type="number" min="0.1" max="168" step="0.5" value="${s.week_hours}">
        <label for="set-planwarn">${t("plan_warn")}</label><select id="set-planwarn">${["late","risk"].map(v=>opt(v,t("plan_warn_"+v),s.plan_warn)).join("")}</select>
        <label for="set-riskh">${t("risk_hours")}</label><input id="set-riskh" type="number" min="0" max="1000" step="0.5" value="${s.risk_hours}" ${s.plan_warn=="risk"?"":"disabled"}>`),
    newtask: () => card(t("default_priority"),
        `<select id="sdp" aria-label="${t("default_priority")}">${s.priorities.map(p=>opt(p,t(p),s.default_priority)).join("")}</select>`
        ) +
      card(t("default_due_time"),
        `<select id="sdt" aria-label="${t("default_due_time")}">${[...Array(24)].map((_,h)=>opt(pad(h)+":00",fmtT(h,0),s.default_due_time)).join("")}</select>`
        ) +
      card(t("ready_priorities"),
        `<div id="set-ready">${s.priorities.map(p=>`<label class="chk"><input type="checkbox" data-rdy="${esc(p)}" ${s.ready_priorities.includes(p)?"checked":""}> ${pbars(p)} ${esc(t(p))}</label>`).join("")}</div><p class="note">${t("ready_priorities_hint")}</p>
        <div style="margin-top:.8rem">${tipChk("set-paid-ready",s.paid_ready,t("paid_ready"),t("paid_ready_hint"))}</div>`
        ),
    fields: () => card(t("types_label"),
        `<div class="tags" id="tg-types"></div>`, t("tag_hint")) +
      card(t("socials_label"), `<div class="tags" id="tg-socials"></div>`, t(
        "tag_hint")) +
      card(t("title_format"), `<div class="tags" id="tg-title"></div>`, t(
        "title_format_hint")),
    payments: () => card(t("currency"),
        `<select id="scur" aria-label="${t("currency")}">${opt("",`${t("currency_auto")} (${L.default_currency||"USD"})`,s.currency)}${(CURS.includes(s.currency)||!s.currency?CURS:[...CURS,s.currency]).map(c=>opt(c,c,s.currency)).join("")}</select>`
        ) +
      card(t("insight_currencies"),
        `<div id="set-icur">${[...new Set([...CURS,...T.map(cur),...s.insight_currencies])].map(c=>`<label class="chk"><input type="checkbox" data-icur="${esc(c)}" ${s.insight_currencies.includes(c)?"checked":""}> ${esc(c)}</label>`).join("")}</div><p class="note">${t("insight_currencies_hint")}</p>`
        ) +
      card(t("payment_methods_label"),
        `<div class="tags" id="tg-pay"></div><label>${t("payment_icons")}</label><div id="pay-icons"></div>`,
        t("tag_hint")),
    shortcuts: () => card(t("cat_shortcuts"),
      `<dl class="keys">${Object.entries(s.shortcuts).map(([k,v])=>`<dt><button type="button" class="kbd" id="sc-${k}" data-sc="${k}">${esc(keyName(v))}</button></dt><dd>${kt("sc_"+k)}</dd>`).join("")}</dl><p class="note">${t("sc_hint")}</p>`
      ),
    data: () => card(t("ref_boards_max"),
        `<input id="set-boards" type="number" min="1" max="50" step="1" value="${s.ref_boards_max}" aria-label="${t("ref_boards_max")}"><p class="note">${t("ref_boards_max_hint")}</p>`) +
      card(t("upload_formats"), `<div class="tags" id="set-formats"></div>`,
        t("upload_formats_hint")) +
      card(t("finished_photos"),
        `<div class="fp" id="set-fp"><span>${fp.count} ${t("files")} · ${fmtBytes(fp.bytes)}</span><button class="sm danger" id="fpclear" ${fp.count?"":"disabled"}>${t("clear_finished")}</button></div>`
        ) +
      card(t("cat_file"),
        `<p class="note" style="margin-top:0">${t("file_intro")}</p>
      <label>${t("file_path")}</label><code class="path" id="set-fpath">${esc(S.settings_file)}</code>
      <div class="frow"><button class="sm" id="fview">${t("file_view")}</button><a class="btn" href="/api/settings/file" download="pupqueue-settings.json">${t("file_download")}</a>
      <label class="btn">${t("file_upload")}<input type="file" id="fup" accept=".json,application/json" hidden></label></div>
      <p class="note">${t("file_upload_help")}</p><pre id="fpre" class="hide"></pre>
      ${importNote?`<div class="fres ${importNote.ok?"":"bad"}">${importNote.html}</div>`:""}`)
  };
  // Google Calendar: your own OAuth client (the secret is never shown again), then Connect signs in on Google's page.
  // One action per step, each with a button to the exact Google page; the client comes from the file Google offers to download
  function googleCard() {
    const g = S.google,
      ready = g.client_id && g.has_secret,
      open = u => `<a class="btn" href="https://console.cloud.google.com/${u}" target="_blank" rel="noopener">${t("google_open")} ↗</a>`,
      done = k => `<span class="gok">✓ ${t(k)}</span>`,
      steps = [
        [open("apis/library/calendar-json.googleapis.com")],
        [open("auth/branding")],
        [open("auth/audience"), "key"], // left in Testing, Google signs you out every 7 days
        [open("auth/clients/create")],
        [`<label class="btn">${t("google_file")}<input type="file" id="gfile" accept=".json,application/json" hidden></label>${ready?done("google_client_ready"):""}`],
        [g.connected ? done("google_connected") : ready ? `<a class="btn primary" href="/api/google/connect">${t("google_connect")}</a>` : `<button class="sm" disabled title="${t("google_connect_need")}">${t("google_connect")}</button>`]
      ],
      setup = `<p class="note">${t("google_intro")}</p><ol class="gsteps">${steps.map(([a,key],i)=>`<li class="${key?"key":""}"><b class="gn">${i+1}</b><span>${t("google_step"+(i+1))}</span>${a}</li>`).join("")}</ol>
      <details class="gfold"><summary>${t("google_manual")}</summary><label for="gcid">${t("google_client_id")}</label><input id="gcid" autocomplete="off" spellcheck="false" value="${esc(g.client_id)}">
      <label for="gcsec">${t("google_client_secret")}</label><input id="gcsec" type="password" autocomplete="off" placeholder="${g.has_secret?esc(t("google_secret_saved")):""}"></details>`;
    return `<div id="set-google"><p class="gst ${g.connected?"ok":""}">${t(g.connected?"google_connected":"google_not_connected")}${g.synced?` · ${t("google_synced")} ${esc(fmtDT(g.synced))}`:""}</p>
      ${g.error?`<div class="fres bad">${esc(t("err_"+g.error))}${g.detail?`<br><small>${esc(g.detail)}</small>`:""}</div>`:""}
      ${g.connected?`<details class="gfold"><summary>${t("google_setup")}</summary>${setup}</details>`:setup}
      <label for="gcal">${t("google_calendar_id")}</label><input id="gcal" autocomplete="off" spellcheck="false" value="${esc(g.calendar_id)}" aria-describedby="gcal-note"><p class="note" id="gcal-note">${t("google_calendar_hint")}</p>
      <div class="frow"><button class="sm" id="gsave">${t("save")}</button>${g.connected?`<button class="sm" id="gsync">${t("google_sync")}</button><button class="sm danger" id="gout">${t("google_disconnect")}</button>`:""}</div></div>`;
  }
  if (!pane[stab]) stab = "calendars";
  const items = setItems();
  const sub = ([c, id, k], cat, i) =>
    `<button class="sub" style="--i:${i}" data-go="${c}:${id}">${cat?`<small>${t("cat_"+c)}</small>`:""}${kt(k)}</button>`;
  const drawNav = () => {
    const q = sq.trim(),
      rank = it => kt(it[2]).toLowerCase().includes(q.toLowerCase()) ? 0 :
      1; // whole-word hits before spread-out ones
    const hits = q && items.filter(it => fuzzy(q, t("cat_" + it[0]) + " " +
      kt(it[2]))).sort((a, b) => rank(a) - rank(b));
    $("#snavl").innerHTML = q ? hits.map(it => sub(it, true)).join("") ||
      `<p class="note">${t("no_results")}</p>` :
      Object.keys(pane).map(k => {
        const own = items.filter(it => it[0] == k),
          open = k == stab,
          roll = open && rolled != k ? "roll" :
          ""; // only a newly opened category rolls open, not every redraw
        return `<button data-tab="${k}" class="${open?"on":""} ${roll}" aria-expanded="${open}">${t("cat_"+k)}<span class="car" aria-hidden="true">›</span></button>` +
          (open ?
            `<div class="subs ${roll}">${own.map((it,i)=>sub(it,false,i)).join("")}</div>` :
            "");
      }).join("");
    if (!q) rolled = stab;
  };
  m.innerHTML =
    `<div class="slayout"><nav class="snav"><input type="search" id="ssearch" placeholder="${t("search_settings")}" aria-label="${t("search_settings")}" value="${esc(sq)}"><div id="snavl"></div></nav><div class="spane">${pane[stab]()}</div></div>`;
  drawNav();
  // unfold downward from 0 to the list's real height; kept with reduced motion on since it is a short, small expand (only the items' drop-in is skipped)
  const rl = s.animations && $(".subs.roll");
  if (rl) rl.animate([{
    height: 0
  }, {
    height: rl.scrollHeight + "px"
  }], {
    duration: 350,
    easing: "cubic-bezier(.2,.7,.3,1)"
  });
  const ss = $("#ssearch");
  ss.oninput = () => {
    sq = ss.value;
    drawNav();
  };
  ss.onkeydown = e => {
    if (e.key == "Enter") $("#snavl [data-go]")?.click();
    else if (e.key == "Escape" && ss.value) {
      e.preventDefault();
      ss.value = sq = "";
      drawNav();
    }
  };
  $("#snavl").onclick = e => {
    const b = e.target.closest("[data-tab]");
    if (b) {
      stab = localStorage.stab = b.dataset.tab;
      importNote = null;
      render();
    }
  };
  if (stab == "display") {
    $("#sth").onchange = e => {
      localStorage.theme = document.documentElement.dataset.theme = e.target
        .value;
      saveSettings({
        theme: e.target.value
      });
    }; // applies at once
    m.querySelectorAll("[data-kc]").forEach(c => c.onchange = () =>
      saveSettings(cur_ => ({
        kind_colors: {
          ...cur_.kind_colors,
          [c.dataset.kc]: c.value
        }
      })).then(render));
    $("#set-emoji").onchange = e => saveSettings({
      emoji: e.target.checked
    });
    $("#set-wipcards").onchange = e => saveSettings({
      wip_on_cards: e.target.checked
    });
  }
  if (stab == "animations") {
    $("#set-anim").onchange = e => {
      document.documentElement.dataset.anim = e.target.checked ? "on" : "off";
      saveSettings({
        animations: e.target.checked
      });
    };
    $("#set-confetti").onchange = e => saveSettings({
      confetti: e.target.checked
    });
    $("#set-csize").onchange = e => saveSettings({
      confetti_size: e.target.value
    });
  }
  if (stab == "board") {
    $("#set-todos").onchange = e => saveSettings({
      todos_on_board: e.target.checked
    });
    $("#set-completed").onchange = e => {
      const v = +e.target.value;
      if (Number.isInteger(v) && v >= 1 && v <= 500) saveSettings({
        completed_limit: v
      });
      else {
        flash(t("err_invalid_completed_limit"), true);
        e.target.value = S.settings.completed_limit;
      }
    };
    $("#set-autoclear").onchange = e => {
      const v = +e.target.value;
      if (Number.isInteger(v) && v >= 0 && v <= 10000) saveSettings({
        completed_auto_clear: v
      });
      else {
        flash(t("err_invalid_auto_clear"), true);
        e.target.value = S.settings.completed_auto_clear;
      }
    };
    $("#clrdone").onclick = async () => {
      if (!await askOk(t("confirm_clear_completed"), t("clear_completed"))) return;
      try {
        flash(t("cleared_n").replace("{n}", (await api("POST", "/api/completed/clear")).cleared));
      } catch (er) {
        flash(er.message, true);
      }
      load();
    };
  }
  if (stab == "structure") {
    $("#set-agile").onchange = e => saveSettings({
      agile: e.target.checked
    }).then(render); // the names change everywhere
    $("#set-todo-order").onchange = e => saveSettings({
      todo_done_last: e.target.checked
    });
    $("#set-delch").onchange = e => saveSettings({
      delete_children: e.target.value
    });
    $("#set-porder").onchange = e => saveSettings({
      project_order: e.target.value
    });
  }
  if (stab == "calendar") {
    $("#set-rwip").onchange = e => saveSettings({
      records_to_wip: e.target.checked
    });
  }
  if (stab == "due") {
    // a number box: saved if it's in range, else the old value comes back
    const num = (id, k, lo, hi, int) => $("#" + id).onchange = e => {
      const v = +e.target.value;
      if (e.target.value !== "" && v >= lo && v <= hi && (!int || Number.isInteger(v))) saveSettings({
        [k]: v
      });
      else {
        flash(t("err_invalid_due_settings"), true);
        e.target.value = S.settings[k];
      }
    };
    num("set-duewarn", "due_warn_days", 0, 365, 1);
    num("set-dayh", "day_hours", 0.1, 24);
    num("set-weekh", "week_hours", 0.1, 168);
    num("set-riskh", "risk_hours", 0, 1000);
    $("#set-plan").onchange = e => saveSettings({
      plan_check: e.target.checked
    });
    m.querySelectorAll("[data-wd]").forEach(c => c.onchange = () => saveSettings({
      work_days: [...m.querySelectorAll("[data-wd]:checked")].map(i => +i.dataset.wd)
    }));
    $("#set-planwarn").onchange = e => {
      $("#set-riskh").disabled = e.target.value != "risk";
      saveSettings({
        plan_warn: e.target.value
      });
    };
  }
  if (stab == "calendars") {
    $("#gsave").onclick = async () => {
      try {
        await api("POST", "/api/google", {
          client_id: $("#gcid").value,
          client_secret: $("#gcsec").value,
          calendar_id: $("#gcal").value
        });
        flash(t("saved"));
      } catch (er) {
        flash(er.message, true);
      }
      load();
    };
    $("#gfile").onchange = async e => { // the client file Google offers to download: {"installed": {"client_id", "client_secret", ...}}
      const file = e.target.files[0];
      let c;
      try {
        c = file.size < 1e5 && JSON.parse(await file.text()).installed;
      } catch {}
      if (!c?.client_id || !c?.client_secret) return flash(t("google_file_bad"), true);
      try {
        await api("POST", "/api/google", {
          client_id: c.client_id,
          client_secret: c.client_secret,
          calendar_id: $("#gcal").value
        });
        flash(t("saved"));
      } catch (er) {
        flash(er.message, true);
      }
      load();
    };
    if ($("#gsync")) $("#gsync").onclick = async () => {
      await api("POST", "/api/google/sync");
      flash(t("google_sync_started"));
      setTimeout(load, 4000); // the sync runs in the background: show its result once it is likely done
    };
    if ($("#gout")) $("#gout").onclick = async () => {
      if (!confirm(t("confirm_google_disconnect"))) return;
      await api("POST", "/api/google/disconnect");
      load();
    };
  }
  if (stab == "newtask") {
    $("#sdp").onchange = e => saveSettings({
      default_priority: e.target.value
    });
    $("#sdt").onchange = e => saveSettings({
      default_due_time: e.target.value
    });
    m.querySelectorAll("[data-rdy]").forEach(c => c.onchange = () =>
      saveSettings({
        ready_priorities: [...m.querySelectorAll("[data-rdy]:checked")].map(
          i => i.dataset.rdy)
      }));
    $("#set-paid-ready").onchange = e => saveSettings({
      paid_ready: e.target.checked
    });
  }
  if (stab == "fields") {
    tagEditor($("#tg-types"), {
      items: s.types,
      save: v => saveSettings({
        types: v
      })
    });
    tagEditor($("#tg-socials"), {
      items: s.socials,
      save: v => saveSettings({
        socials: v
      })
    });
    tagEditor($("#tg-title"), {
      items: s.title_order,
      allowed: PARTS,
      save: v => saveSettings({
        title_order: v
      })
    });
  }
  if (stab == "payments") {
    $("#scur").onchange = e => saveSettings({
      currency: e.target.value
    });
    m.querySelectorAll("[data-icur]").forEach(c => c.onchange = () =>
      saveSettings({
        insight_currencies: [...m.querySelectorAll("[data-icur]:checked")].map(i => i.dataset.icur)
      }));
    const icons = $("#pay-icons"),
      drawIcons = () => {
        const ps = S.settings;
        icons.innerHTML = ps.payment_methods.map(n =>
          `<div class="prow">${payIcon(n)}<span class="pn">${esc(n)}</span><label class="btn">${t("icon_upload")}<input type="file" accept="image/*" hidden data-pi="${esc(n)}"></label>${ps.payment_icons[n]?`<button class="sm" data-pr="${esc(n)}">${t("icon_reset")}</button>`:""}</div>`
          ).join("");
      };
    tagEditor($("#tg-pay"), {
      items: s.payment_methods,
      save: (v, ren) => saveSettings(cs => {
        const ic = {
          ...cs.payment_icons
        }; // a renamed method keeps its icon
        if (ren && ic[ren.from]) {
          ic[ren.to] = ic[ren.from];
          delete ic[ren.from];
        }
        return {
          payment_methods: v,
          payment_icons: ic
        };
      }).then(drawIcons)
    });
    icons.onchange = async e => {
      const inp = e.target.closest("[data-pi]"),
        file = inp?.files[0];
      if (!file) return;
      inp.value = "";
      let url;
      try {
        url = await iconURL(file);
      } catch {
        return flash(t("err_invalid_icon"), true)
      };
      await saveSettings(cs => ({
        payment_icons: {
          ...cs.payment_icons,
          [inp.dataset.pi]: url
        }
      }));
      drawIcons();
    };
    icons.onclick = e => {
      const b = e.target.closest("[data-pr]");
      if (!b) return;
      saveSettings(cs => {
        const {
          [b.dataset.pr]: _, ...rest
        } = cs.payment_icons;
        return {
          payment_icons: rest
        };
      }).then(drawIcons);
    };
    drawIcons();
  }
  if (stab == "shortcuts") m.querySelectorAll("[data-sc]").forEach(b => {
    let rec =
    false; // click, then press the new keys; Escape or clicking away cancels
    b.onclick = () => {
      rec = true;
      b.textContent = t("sc_press");
      b.classList.add("on");
    };
    b.onblur = () => {
      if (rec) render();
    };
    b.onkeydown = e => {
      if (!rec || ["Control", "Alt", "Shift", "Meta"].includes(e.key))
        return;
      e.preventDefault();
      rec = false;
      const c = combo(e);
      if (c == "Escape") return render();
      if (Object.entries(s.shortcuts).some(([k, v]) => k != b.dataset
          .sc && v == c)) {
        flash(t("err_invalid_shortcuts"), true);
        return render();
      }
      saveSettings({
        shortcuts: {
          ...s.shortcuts,
          [b.dataset.sc]: c
        }
      }).then(render);
    };
  });
  if (stab == "data") $("#fpclear").onclick = async () => {
    if (confirm(t("confirm_clear_finished"))) {
      await api("POST", "/api/photos/clear-finished");
      load();
    }
  };
  if (stab == "data") {
    $("#set-boards").onchange = e => {
      const v = +e.target.value;
      if (Number.isInteger(v) && v >= 1 && v <= 50) saveSettings({
        ref_boards_max: v
      });
      else {
        flash(t("err_invalid_boards"), true);
        e.target.value = S.settings.ref_boards_max;
      }
    };
    tagEditor($("#set-formats"), {
      items: s.upload_formats,
      save: v => saveSettings({
        upload_formats: v
      }).then(render) // shows them as saved: ".PDF" becomes pdf
    });
    $("#fview").onclick = async () => {
      const pre = $("#fpre"),
        show = pre.classList.contains("hide");
      if (show) pre.textContent = await fetch("/api/settings/file").then(
        r => r.text());
      pre.classList.toggle("hide", !show);
      $("#fview").textContent = t(show ? "file_hide" : "file_view");
    };
    $("#fup").onchange = async e => {
      const f = e.target.files[0];
      e.target.value = "";
      if (!f) return;
      try {
        const r = await api("POST", "/api/settings/import", await f.text());
        importNote = {
          ok: true,
          html: `<b>${t("import_applied")}:</b> ${r.applied.map(esc).join(", ")||"—"}${r.ignored.length?`<br><b>${t("import_ignored")}:</b> ${r.ignored.map(esc).join(", ")}`:""}`
        };
      } catch (er) {
        importNote = {
          ok: false,
          html: esc(er.message)
        };
      }
      await load();
    };
  }
  if (jumpTo) {
    const el = $("#" + jumpTo[1]);
    jumpTo = null;
    if (el) {
      el.scrollIntoView({
        block: "center"
      });
      (el.closest(".settings") || el).classList.add("flashset");
    }
  }
}
