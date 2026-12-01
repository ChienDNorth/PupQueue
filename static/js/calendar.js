/* ---------- calendar ---------- */
const HH = 96; // pixels per hour; the stylesheet takes it from --hh
let cv = kept("CV", {
    mode: "week",
    day: ""
  }), // day "" = today
  calScroll = null,
  cdrag = null,
  dragged = false;
if (/^#\d{4}-\d{2}-\d{2}$/.test(location.hash)) { // a link from a time record opens its day
  cv.day = location.hash.slice(1);
  history.replaceState(null, "", "/calendar");
}
const dkey = d => `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const dparse = k => {
  const [y, m, d] = k.split("-").map(Number);
  return new Date(y, m - 1, d);
};
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const calDays = () => {
  const d = cv.day ? dparse(cv.day) : new Date(),
    from = cv.mode == "day" ? d : addDays(d, -((d.getDay() - (L.week_start | 0) + 7) % 7));
  return [...Array(cv.mode == "day" ? 1 : 7)].map((_, i) => addDays(from, i));
};
// the parts of the records inside one day (a record past midnight shows in both days); the running one ends now
const segsOn = d => {
  const a = d.getTime(),
    b = addDays(d, 1).getTime();
  return R.map(r => ({
      r,
      s: new Date(r.start).getTime(),
      e: r.end ? new Date(r.end).getTime() : Date.now()
    })).filter(g => g.s < b && g.e > a)
    .map(g => ({
      ...g,
      a: Math.max(g.s, a),
      b: Math.min(g.e, b)
    })).sort((x, y) => x.a - y.a || y.b - x.b);
};
// blocks that overlap share the column's width, like Google Calendar: each gets the first free lane of its group
const lanes = segs => {
  let group = [],
    end = 0;
  const flush = () => {
    const n = Math.max(...group.map(g => g.lane)) + 1;
    group.forEach(g => g.n = n);
    group = [];
  };
  for (const g of segs) {
    if (group.length && g.a >= end) flush();
    const used = group.filter(o => o.b > g.a).map(o => o.lane);
    g.lane = 0;
    while (used.includes(g.lane)) g.lane++;
    group.push(g);
    end = Math.max(end, g.b);
  }
  if (group.length) flush();
  return segs;
};
console.assert(JSON.stringify(lanes([{a:0,b:2},{a:1,b:3},{a:2,b:4},{a:5,b:6}]).map(g=>[g.lane,g.n])) == "[[0,2],[1,2],[0,2],[0,1]]", "lanes");
const dayMs = g => g.b - g.a;
// short times like Google Calendar: 4am, 5:45pm (24-hour: 04:00)
const hS = (h, m) => L.hour12 ? `${h%12||12}${m?":"+pad(m):""}${t(h<12?"am":"pm").toLowerCase()}` : `${pad(h)}:${pad(m)}`;
// from, to and how long: "4 – 5:45am · 1h45min" (the first am/pm is left out when both match)
const span = (s, e) => {
  s = new Date(s);
  e = new Date(e);
  const a = hS(s.getHours(), s.getMinutes());
  return `${L.hour12 && s.getHours() < 12 == e.getHours() < 12 ? a.replace(/[^\d:]+$/, "") : a} – ${hS(e.getHours(), e.getMinutes())} · ${fmtSecs((e - s) / 1000)}`;
};

function blk(g) {
  const x = T.find(y => y.id == g.r.item),
    d0 = new Date(g.a).setHours(0, 0, 0, 0),
    when = g.r.end ? span(g.s, g.e) : `${hm(g.s)} – ${t("blk_running")}`,
    name = x ? x.title : "?";
  return `<button type="button" class="blk ${g.r.plan?"plan":""} ${g.r.end?"":"run"}" data-r="${g.r.id}" aria-label="${esc(`${x?kname(x.kind)+": ":""}${name}, ${when}${g.r.plan?", "+t("planned"):""}`)}" title="${esc(name+(g.r.note?"\n"+g.r.note:""))}"
    style="top:${(g.a-d0)/36e5*HH}px;height:${Math.max(dayMs(g)/36e5*HH,14)}px;left:calc(${g.lane} * 100% / ${g.n});width:calc(100% / ${g.n} - 3px);--c:${x?S.settings.kind_colors[x.kind]:"#888"}">
    <b>${x?emo(x):""}${esc(name)}</b><small>${when}</small>${g.r.end&&g.b==g.e?`<i class="rz"></i>`:""}</button>`; // the resize edge sits on the part that holds the real end
}

function page(m) {
  const days = calDays(),
    today = dkey(new Date()),
    cols = days.map(d => ({
      d,
      segs: lanes(segsOn(d))
    }));
  const tot = (segs, plan) => segs.filter(g => !!g.r.plan == plan).reduce((s, g) => s + dayMs(g), 0) / 1000,
    sum = plan => cols.reduce((s, c) => s + tot(c.segs, plan), 0);
  const title = days.length == 1 ? fmtD(days[0]) : new Intl.DateTimeFormat(loc(), {
    year: "numeric",
    month: "short",
    day: "numeric"
  }).formatRange(days[0], days[6]);
  const nowTop = (Date.now() - new Date().setHours(0, 0, 0, 0)) / 36e5 * HH;
  m.innerHTML =
    `<div class="calv"><div class="ctool"><button type="button" id="ctoday">${t("today")}</button><button type="button" class="ib big" id="cprev" aria-label="${t("cal_prev")}" title="${t("cal_prev")}">‹</button><button type="button" class="ib big" id="cnext" aria-label="${t("cal_next")}" title="${t("cal_next")}">›</button>
    <h2>${esc(title)}</h2>${tip(kt("cal_info"),undefined,0,"calendar:set-rwip")}<span class="sp"></span>
    <span class="count">${t("time_spent")} ${fmtSecs(sum(false))} · ${t("planned")} ${fmtSecs(sum(true))}</span>
    ${sl("cmode",[["day",t("cal_day")],["week",t("cal_week")]],cv.mode)}<button type="button" class="primary" id="cadd">+ ${t("cal_add")}</button></div>
    <div class="cgrid" style="--n:${days.length};--hh:${HH}px"><div class="chead"><div></div>${cols.map(({d,segs})=>`<div class="${dkey(d)==today?"today":""}"><small>${esc(d.toLocaleDateString(loc(),{weekday:"short"}))}</small><b>${d.getDate()}</b><small class="dim">${tot(segs,false)?fmtSecs(tot(segs,false)):"&nbsp;"}</small></div>`).join("")}</div>
    <div class="cbody" id="cbody"><div class="chours">${[...Array(24)].map((_,h)=>`<span>${h?hS(h,0):""}</span>`).join("")}</div>
    ${cols.map(({d,segs})=>`<div class="cday" data-d="${dkey(d)}">${dkey(d)==today?`<i class="cnow" style="top:${nowTop}px"></i>`:""}${segs.map(blk).join("")}</div>`).join("")}</div></div></div>`;
  const cb = $("#cbody"),
    go = n => {
      cv.day = dkey(addDays(calDays()[0], n));
      keep("CV", cv);
      render();
    };
  cb.scrollTop = calScroll ?? Math.max(0, nowTop - 2 * HH); // first visit: a little before now
  cb.onscroll = () => calScroll = cb.scrollTop;
  $("#cprev").onclick = () => go(cv.mode == "day" ? -1 : -7);
  $("#cnext").onclick = () => go(cv.mode == "day" ? 1 : 7);
  $("#ctoday").onclick = () => {
    cv.day = "";
    keep("CV", cv);
    render();
  };
  $("#cmode").onchange = e => {
    cv.mode = e.target.value;
    cv.day ||= dkey(new Date());
    keep("CV", cv);
    render();
  };
  $("#cadd").onclick = () => { // the last hour, on the quarter
    const e = new Date(Math.round(Date.now() / 9e5) * 9e5);
    openBlk({
      item: sel || "",
      start: new Date(e - 36e5),
      end: e
    });
  };
  cb.onpointerdown = calDown;
  cb.onclick = calClick;
}
// called every second by common.js: moves the "now" line and grows the running block
function calTick() {
  const n = $(".cnow");
  if (!n) return;
  const top = (Date.now() - new Date().setHours(0, 0, 0, 0)) / 36e5 * HH;
  n.style.top = top + "px";
  if (!cdrag) $(".cnow~.blk.run")?.style.setProperty("height", Math.max(top - parseFloat($(".cnow~.blk.run").style.top), 14) + "px");
}
// the day column and the minute (on the quarter hour) under the pointer
const at = e => {
  const col = [...document.querySelectorAll(".cday")].find(c => {
    const r = c.getBoundingClientRect();
    return e.clientX >= r.left && e.clientX < r.right;
  });
  if (!col) return null;
  const min = Math.round((e.clientY - col.getBoundingClientRect().top) / HH * 4) * 15;
  return {
    col,
    min: Math.max(0, Math.min(1440, min))
  };
};
const when = (col, min) => {
  const d = dparse(col.dataset.d);
  d.setMinutes(min);
  return d;
};
// mouse: drag on an empty spot to add time, drag a block to move it, drag its bottom edge to change its end. Touch scrolls; tapping still works
function calDown(e) {
  if (e.button || e.pointerType != "mouse") return;
  const b = e.target.closest(".blk"),
    r = b && R.find(z => z.id == b.dataset.r),
    p = at(e);
  if (!p || b && !r.end || !b && !e.target.closest(".cday")) return; // the running block moves only by stopping it
  cdrag = {
    type: !b ? "new" : e.target.closest(".rz") ? "end" : "move",
    r,
    b,
    p0: p,
    x0: e.clientX,
    y0: e.clientY,
    on: false
  };
}
document.addEventListener("pointermove", e => {
  const d = cdrag,
    p = d && at(e);
  if (!p || !d.on && Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < 5) return; // a small wobble is still a click
  if (!d.on) {
    d.on = true;
    document.body.classList.add("cdragging");
    if (d.type == "new") {
      d.b = document.createElement("div");
      d.b.className = "blk ghost";
      d.p0.col.append(d.b);
    } else d.h0 = d.b.offsetHeight;
  }
  if (d.type == "new") {
    const a = Math.min(d.p0.min, p.min),
      b = Math.max(d.p0.min + 15, p.min);
    Object.assign(d.b.style, {
      top: a / 60 * HH + "px",
      height: (b - a) / 60 * HH + "px",
      left: 0,
      width: "calc(100% - 3px)"
    });
    d.span = [when(d.p0.col, a), when(d.p0.col, b)];
    d.b.innerHTML = `<b>${t("blk_no_title")}</b><small>${span(...d.span)}</small>`;
  } else if (d.type == "move") {
    const ms = when(p.col, p.min) - when(d.p0.col, d.p0.min);
    d.b.style.transform = `translate(${p.col.getBoundingClientRect().left-d.p0.col.getBoundingClientRect().left}px,${(p.min-d.p0.min)/60*HH}px)`;
    d.span = [new Date(+new Date(d.r.start) + ms), new Date(+new Date(d.r.end) + ms)];
    $("small", d.b).textContent = span(...d.span);
  } else {
    const s = new Date(d.r.start),
      e2 = new Date(Math.max(+new Date(d.r.end) + (p.min - d.p0.min) * 6e4, +s + 9e5)); // at least a quarter hour
    d.b.style.height = Math.max(d.h0 + (e2 - new Date(d.r.end)) / 36e5 * HH, 14) + "px";
    d.span = [s, e2];
    $("small", d.b).textContent = span(...d.span);
  }
});
document.addEventListener("pointerup", async () => {
  const d = cdrag;
  cdrag = null;
  document.body.classList.remove("cdragging");
  if (!d?.on || !d.span) return;
  dragged = true; // the click that follows the drop opens nothing
  setTimeout(() => dragged = false);
  if (d.type == "new") {
    d.b.remove();
    return openBlk({
      item: sel || "",
      start: d.span[0],
      end: d.span[1]
    });
  }
  try {
    await api("POST", "/api/records", {
      id: d.r.id,
      start: localISO(d.span[0]),
      end: localISO(d.span[1])
    });
  } catch (er) {
    flash(er.message, true);
  }
  load();
});
document.addEventListener("keydown", e => {
  if (e.key == "Escape" && cdrag?.on) {
    cdrag = null;
    document.body.classList.remove("cdragging");
    render();
  }
});

function calClick(e) {
  if (dragged) return;
  const b = e.target.closest(".blk");
  if (b) {
    const r = R.find(z => z.id == b.dataset.r);
    return r.end ? openBlk(r) : pick(r.item); // the running one: its item's details, with the stopwatch button
  }
  const col = e.target.closest(".cday"),
    p = col && at(e);
  if (!p) return;
  const a = Math.floor(p.min / 30) * 30; // a click adds an hour from the half hour
  openBlk({
    item: sel || "",
    start: when(col, a),
    end: when(col, a + 60)
  });
}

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
  <div class="dfoot">${r.id?`<button type="button" class="danger" id="bdel" style="margin-right:auto">${t("delete")}</button>`:""}<button type="button" id="bcx">${t("cancel")}</button><button class="primary" type="submit">${t("save")}</button></div>`;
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
