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
  const list = T.filter(x => (F.done || x.status != "Completed") && (x.kind !=
    "todo" || !x.parent)).filter(x => {
    if (!F.snoozed && snoozed(x)) return false;
    if (!findTask(F.q, x)) return false;
    if (F.prio.startsWith("eq:") && x.priority != F.prio.slice(3))
    return false;
    if (!inR(x.price.trim(), F.price)) return false;
    if (F.paid.length && !F.paid.includes(payState(x))) return false;
    if (F.type.length && !F.type.includes(x.type)) return false;
    return inR(x.estimate_min, F.est);
  });
  list.sort(F.estSort ? (a, b) => {
      const x = est(a),
        y = est(b);
      return (x === null) - (y === null) || (F.estSort == "asc" ? x - y : y -
        x) || byPrio(a, b);
    } // no estimate: last
    :
    F.prio == "sort:asc" ? (a, b) => pr(b.priority) - pr(a.priority) || (a
      .due || "~").localeCompare(b.due || "~") : byPrio);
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
