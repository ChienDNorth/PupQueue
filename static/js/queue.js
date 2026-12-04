/* ---------- queue ---------- */
function tree() {
  const node = x => {
    const kids = kidsOf(x.id),
      lab =
      `${kicon(x.kind)}${emo(x)}<span class="${x.status=="Completed"?"done":""}">${esc(x.title)}</span>`;
    return kids.length ?
      `<details ${openT.has(x.id)?"open":""}><summary data-pick="${x.id}" class="${sel==x.id?"on":""}">${lab}</summary><div>${kids.map(node).join("")}</div></details>` :
      `<div class="leaf ${sel==x.id?"on":""}" data-pick="${x.id}" tabindex="0" role="button">${lab}</div>`;
  };
  const loose = looseItems();
  return `<div class="tree">${T.filter(x=>x.kind=="project").map(node).join("")}${loose.length?`<div class="kd" style="margin:.6rem .4rem .2rem">${esc(kt("no_parent"))}</div>${loose.map(node).join("")}`:""}${T.length?"":`<p class="count">${t("no_tasks")}</p>`}</div>`;
}

function page(m) {
  const P = S.settings.priorities,
    inR = (v, r) => !r || v !== "" && +v >= r[0] && +v <= r[1],
    est = x => x.estimate_min === "" ? null : +x.estimate_min;
  const base = T.filter(x => (F.done || x.status != "Completed") && (x.kind !=
    "todo" || !x.parent)).filter(x => {
    if (!F.snoozed && snoozed(x)) return false;
    if (!findTask(F.q, x)) return false;
    if (F.prio.startsWith("eq:") && x.priority != F.prio.slice(3))
    return false;
    if (!inR(x.price.trim(), F.price)) return false;
    if (F.paid.length && !F.paid.includes(payState(x))) return false;
    if (F.type.length && !F.type.includes(x.type)) return false;
    return inR(x.estimate_min, F.est);
  }), // every filter but the timeline months: the Timeline menu counts from it
  list = base.filter(x => !F.tl.length || F.tl.includes(tlKey(x, F.tlBy == "due" ? "due" : "timeline")));
  const cmp = F.estSort ? (a, b) => {
      const x = est(a),
        y = est(b);
      return (x === null) - (y === null) || (F.estSort == "asc" ? x - y : y -
        x) || byPrio(a, b);
    } // no estimate: last
    :
    F.prio == "sort:asc" ? (a, b) => pr(b.priority) - pr(a.priority) || (a
      .due || "~").localeCompare(b.due || "~") : byPrio;
  const tk = F.tlBy == "due" ? "due" : "timeline"; // the Time filter sorts by the timeline (default) or the due date
  list.sort(pinFirst(F.tlSort ? (a, b) => !a[tk] - !b[tk] || (F.tlSort == "asc" ? 1 : -1) * a[tk]
    .localeCompare(b[tk]) || cmp(a, b) : cmp)); // none set: last
  const pmax = Math.ceil(Math.max(0, ...T.map(x => parseFloat(x.price)).filter(
    isFinite))) || 100;
  const emax = Math.ceil(Math.max(0, ...T.filter(x => x.estimate_min !== "")
    .map(x => +x.estimate_min)) / 5) * 5 || 480;
  const rng = (r, f) => r ? `: ${f(r[0])}–${r[1]===Infinity?"∞":f(r[1])}` : "";
  const advOn = F.price || F.est || F.estSort || F.snoozed || F
  .done; // highlight the button so hidden filters aren't forgotten
  const side = localStorage.side == "1";
  m.innerHTML =
    `<div class="qlay">${side?`<aside class="side">${tree()}</aside>`:""}<div class="wrap">${searchBox()}<div class="toolbar"><button class="ib" id="side" aria-expanded="${side}" title="${esc(kt("side_toggle"))}" aria-label="${esc(kt("side_toggle"))}">${MENU}</button><b>${t("filters")}</b>${tip(kt("info_queue"))}
  ${sl("fp",[["all",t("priority")+": "+t("all")],...P.map(p=>["eq:"+p,t("only")+" "+t(p)]),["sort:desc",t("prio_high_low")],["sort:asc",t("prio_low_high")]],F.prio)}
  <button id="ftl" class="tlb ${F.tl.length||F.tlSort?"on":""}" aria-haspopup="true">${CAL}${t("time_filter")}${F.tl.length?` (${F.tl.length})`:""}${F.tlSort?` · ${t(F.tlBy=="due"?"due_short":"timeline")}${{asc:" ↑",desc:" ↓"}[F.tlSort]}`:""} ▾</button>
  ${msel("ft",t("type"),F.type)}
  ${msel("fd",t("part_paid"),F.paid)}
  <button id="fadv" class="${advOn?"on":""}" aria-expanded="${F.adv}">${PLUS}${t("adv_filters")}</button>
  <span class="sp"></span><span class="count">${list.length} ${t("tasks_word")}</span>
  ${F.adv?`<div class="adv"><button id="fpr" class="${F.price?"on":""}">${t("price_range")}${rng(F.price,String)} ▾</button>
  <button id="fes" class="${F.est||F.estSort?"on":""}">${t("est_range")}${rng(F.est,fmtDur)}${{asc:" ↑",desc:" ↓"}[F.estSort]||""} ▾</button>
  <label><input type="checkbox" id="fs" ${F.snoozed?"checked":""}> ${t("show_snoozed")}</label>
  <label><input type="checkbox" id="fc" ${F.done?"checked":""}> ${t("show_finished")}</label></div>`:""}</div>
  ${list.map(x=>card(x)).join("")||`<p class="count">${t("no_tasks")}</p>`}</div></div>`;
  const bind = (id, k, f = e => e.value) => {
    $("#" + id).onchange = e => {
      F[k] = f(e.target);
      render();
    };
  };
  bindSearch();
  bind("fp", "prio");
  [
    ["ft", "type", S.settings.types.map(x => [x, x])],
    ["fd", "paid", [["yes",t("yes")],["partial",t("partial")],["no",t("no")]]]
  ].forEach(([id, k, o]) => $("#" + id).onclick = e => multiMenu(e.currentTarget, o, F[k], v => {
    F[k] = v;
    render();
  }));
  $("#fadv").onclick = () => {
    F.adv = !F.adv;
    render();
  };
  $("#ftl").onclick = e => tlMenu(e.currentTarget, (ms, by) => base.filter(x => !ms.length || ms.includes(tlKey(x, by))).length, (ms, so, by) => {
    F.tl = ms;
    F.tlSort = so;
    F.tlBy = by;
    render();
  });
  if (!F.adv) return;
  bind("fs", "snoozed", e => e.checked);
  bind("fc", "done", e => e.checked);
  $("#fpr").onclick = e => rangeMenu(e.currentTarget, {
    max: pmax,
    step: 1,
    val: F.price || lastPrice() || [0, pmax],
    show: n => n === Infinity ? "" : String(n),
    read: numRead,
    apply: r => {
      F.price = r;
      if (r) localStorage.priceRange = JSON.stringify(r);
      render();
    }
  }); // the last range used is offered again next time
  $("#fes").onclick = e => rangeMenu(e.currentTarget, {
    max: emax,
    step: 5,
    val: F.est || [0, emax],
    show: n => n === Infinity ? "" : fmtDur(n),
    read: parseDur,
    extra: `<div class="rsort">${[["",t("sort_none")],["asc",t("sort_short_long")],["desc",t("sort_long_short")]].map(([v,l])=>`<label><input type="radio" name="esort" value="${v}" ${F.estSort==v?"checked":""}> ${l}</label>`).join("")}</div>`,
    apply: (r, menu) => {
      F.est = r;
      F.estSort = menu ? $("input[name=esort]:checked", menu)?.value ||
        "" : "";
      render();
    }
  });
}

// the Time filter: sort by the timeline or the due date, then quick picks and a month grid with how many items each month has. Several months can be ticked;
// Shift+click ticks every month from the last one clicked. Nothing changes until Apply, which says how many items will show
function tlMenu(anchor, count, apply) {
  const now = new Date(),
    ym = (y, m) => { // m can run past December: it rolls into the next year
      const d = new Date(y, m, 1);
      return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
    },
    cur = ym(now.getFullYear(), now.getMonth()),
    soon = n => ym(now.getFullYear(), now.getMonth() + n),
    mon = (i, f) => new Date(2000, i, 1).toLocaleDateString(loc(), {
      month: f
    }),
    quick = [["tl_this", [soon(0)]], ["tl_next", [soon(1)]], ["tl_next3", [soon(0), soon(1), soon(2)]], ["tl_none", ["none"]]];
  let pick = new Set(F.tl),
    sort = F.tlSort,
    by = F.tlBy == "due" ? "due" : "timeline",
    last = null,
    year = +[...pick].filter(v => v != "none").sort()[0]?.slice(0, 4) || now.getFullYear();
  const same = l => l.length == pick.size && l.every(v => pick.has(v)),
    html = () => `<div class="tlpop"><div class="seg" role="radiogroup" aria-label="${t("tl_sort_by")}">${[["timeline", t("timeline")], ["due", t("due_short")]].map(([v, l]) => `<button type="button" role="radio" aria-checked="${by == v}" data-tb="${v}">${l}</button>`).join("")}</div>
    <div class="seg" role="radiogroup" aria-label="${t("tl_sort")}">${[["", t("sort_none")], ["asc", t("tl_soon_first")], ["desc", t("tl_late_first")]].map(([v, l]) => `<button type="button" role="radio" aria-checked="${sort == v}" data-ts="${v}">${l}</button>`).join("")}</div>
    <div class="tlq">${quick.map(([k, v]) => `<button type="button" aria-pressed="${same(v)}" data-tq="${v}">${t(k == "tl_none" && by == "due" ? "tl_none_due" : k)}<small>${count(v, by)}</small></button>`).join("")}</div>
    <div class="tly"><button type="button" data-ty="-1" aria-label="${t("prev_year")}">‹</button><b>${year}</b><button type="button" data-ty="1" aria-label="${t("next_year")}">›</button></div>
    <div class="tlg">${[...Array(12)].map((_, i) => {
      const v = ym(year, i), c = count([v], by);
      return `<button type="button" class="${v == cur ? "now" : ""} ${c ? "" : "zero"}" aria-pressed="${pick.has(v)}" data-tm="${v}" aria-label="${mon(i, "long")} ${year}: ${c} ${t("tasks_word")}">${mon(i, "short")}<small>${c || ""}</small></button>`;
    }).join("")}</div><p class="tlhint">${t("tl_hint")}</p>
    <div class="racts"><button type="button" data-tc>${t("clear")}</button><button type="button" class="primary" data-ta>${t("tl_show").replace("{n}", count([...pick], by))}</button></div></div>`;
  popMenu(anchor, html(), e => {
    const b = e.target.closest("button[data-tb],button[data-ts],button[data-tq],button[data-ty],button[data-tm],button[data-ta],button[data-tc]");
    if (!b) return;
    const d = b.dataset,
      [k, v] = Object.entries(d)[0];
    if (k == "ta" || k == "tc") {
      closeMenu();
      return k == "ta" ? apply([...pick], sort, by) : apply([], "", by);
    }
    if (k == "tb") {
      by = v;
      if (!sort) sort = "asc"; // picking what to sort by means sorting
    }
    if (k == "ts") sort = v;
    if (k == "ty") year += +v;
    if (k == "tq") { // a quick pick replaces the months ticked; clicking it again clears them
      const l = v.split(",");
      pick = new Set(same(l) ? [] : l);
      if (l[0] != "none") year = +l[0].slice(0, 4);
    }
    if (k == "tm") {
      if (e.shiftKey && last) {
        const [a, z] = [last, v].sort();
        for (let m = a; m <= z; m = ym(+m.slice(0, 4), +m.slice(5))) pick.add(m);
      } else pick.has(v) ? pick.delete(v) : pick.add(v);
      last = v;
    }
    const m = $("#pmenu");
    m.innerHTML = html();
    $(`[data-${k}="${v}"]`, m)?.focus(); // the redraw replaced the button: keep the keyboard's place
  });
}
