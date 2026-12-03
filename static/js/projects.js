/* ---------- projects page ---------- */
function page(m) {
  const ord = pord;
  const hit = x => findTask(F.q, x) && (PF.status == "all" || (PF.status ==
      "open" ? x.status != "Completed" : x.status == PF.status)) && (PF.prio ==
      "all" || x.priority == PF.prio) &&
    (!PF.type.length || PF.type.includes(x.type)) && (!PF.paid.length || PF.paid.includes(payState(x)));
  const fon = F.q.trim() || JSON.stringify(PF) != JSON.stringify(PF0),
    hits = T.filter(hit),
    shown = new Set();
  for (const h of hits)
    for (let y = h; y && !shown.has(y.id); y = T.find(z => z.id == y.parent))
      shown.add(y.id); // a match keeps its parents, so it shows where it sits
  const kidsIn = id => kidsOf(id).filter(y => !fon || shown.has(y.id));
  const prog = x => {
    const k = kidsOf(x.id),
      d = k.filter(y => y.status == "Completed")
      .length; // share of the items inside that are finished
    return k.length ?
      `<div class="pg"><i style="width:${d/k.length*100}%"></i></div><small>${d}/${k.length}</small>` :
      `<span class="dim">—</span>`;
  };
  const due = x => {
    if (!x.due) return "";
    const d = new Date(x.due);
    return `<span class="${d<new Date()&&x.status!="Completed"?"late":""}" title="${esc(fmtDT(x.due))}">${esc(d.toLocaleDateString(loc(),{month:"short",day:"numeric"}))}</span>`;
  };
  const row = (x, lv) => {
    const kids = kidsIn(x.id),
      open = fon || openT.has(x.id); // filtering: every match is unfolded
    return `<div class="pr ${lv?"":"top"} ${sel==x.id?"on":""} ${x.status=="Completed"?"fin":""} ${fon&&!hits.includes(x)?"ctx":""}" data-row="${x.id}" style="--lv:${lv}" tabindex="0" draggable="true">
      <div class="pt">${kids.length&&fon?`<span class="chev open" aria-hidden="true">›</span>`:kids.length?`<button class="chev ${open?"open":""}" data-tog="${x.id}" aria-expanded="${open}" title="${t("toggle_children")}" aria-label="${t("toggle_children")}">›</button>`:`<span class="chev"></span>`}${kicon(x.kind)}${emo(x,1)}<span class="pn" title="${esc(fullTitle(x))}">${esc(x.title)}</span>${x.type?`<span class="kd">${esc(x.type)}</span>`:""}${snoozed(x)?"💤":""}</div>
      <div><span class="st" data-s="${x.status}">${t(x.status)}</span>${x.status=="Completed"&&x.completed_at?`<small class="dim fd" title="${t("finished_at")}: ${esc(fmtDT(x.completed_at))}">${esc(new Date(x.completed_at).toLocaleDateString(loc(),{month:"short",day:"numeric"}))}</small>`:""}</div>
      <div class="pp">${pbars(x.priority)}<small>${esc(x.priority)}</small></div><div class="pgc">${prog(x)}</div><div>${due(x)}</div><div>${esc(x.estimate)}</div>
      <div>${x.price?payChip(x):""}</div><div class="acts-r">${watchBtn(x)}${doneBtn(x)}</div>${doneBar(x)}</div>${open?ord(kids).map(k=>row(k,lv+1)).join(""):""}`;
  };
  const loose = looseItems().filter(x => !fon || shown.has(x.id)),
    tops = T.filter(x => x.kind == "project" && (!fon || shown.has(x.id)));
  m.innerHTML =
    `<div class="wrap"><div class="ph"><h2>${esc(kname("project",1))}</h2>${tip(kt("info_projects"),undefined,0,"structure:set-porder")}<span class="count">${KINDS.map(k=>{const n=T.filter(x=>x.kind==k).length;return `${n} ${esc(kname(k,n!=1))}`}).join(" · ")}</span>
    <span class="sp"></span>${fon?"":`<button class="sm" data-all="1">${t("expand_all")}</button><button class="sm" data-all="0">${t("collapse_all")}</button>`}</div>
    ${searchBox()}<div class="toolbar"><b>${t("filters")}</b>${tip(t("info_pfilters"))}
    ${sl("pfs",[["all",t("status")+": "+t("all")],["open",t("status_open")],...S.statuses.map(s=>[s,t(s)])],PF.status)}
    ${sl("pfp",[["all",t("priority")+": "+t("all")],...S.settings.priorities.map(p=>[p,t("only")+" "+p])],PF.prio)}
    ${msel("pft",t("type"),PF.type)}
    ${msel("pfd",t("part_paid"),PF.paid)}
    ${fon?`<button id="pfx">${t("clear")}</button><span class="sp"></span><span class="count">${hits.length} ${t("tasks_word")}</span>`:""}</div>
    <div class="ptab"><div class="pr hd"><div>${t("title")}</div><div>${t("status")}</div><div>${t("priority")}</div><div>${t("progress")}</div><div>${t("due_short")}</div><div>${t("estimate_short")}</div><div>${t("paid")}</div><div></div></div>
    ${ord(tops).map(x=>row(x,0)).join("")}<div class="psec ${loose.length?"":"empty"}">${esc(kt("no_parent"))}</div>${loose.length?`${ord(loose).map(x=>row(x,0)).join("")}`:""}
    ${tops.length||loose.length?"":`<p class="count" style="padding:1rem">${t("no_tasks")}</p>`}</div></div>`;
  bindSearch();
  [
    ["pfs", "status"],
    ["pfp", "prio"]
  ].forEach(([id, k]) => $("#" + id).onchange = e => {
    PF[k] = e.target.value;
    render();
  });
  [
    ["pft", "type", S.settings.types.map(x => [x, x])],
    ["pfd", "paid", [["yes",t("yes")],["partial",t("partial")],["no",t("no")]]]
  ].forEach(([id, k, o]) => $("#" + id).onclick = e => multiMenu(e.currentTarget, o, PF[k], v => {
    PF[k] = v;
    render();
  }));
  if (fon) $("#pfx").onclick = () => {
    Object.assign(PF, PF0);
    F.q = "";
    render();
  };
  // drag onto a parent row = goes inside it; onto the top / bottom half of a row = cuts in before / after it; onto "No parent" = leaves its parent.
  // A spot that breaks the rules is refused, so the browser slides the row back and a message says why
  const tab = $(".ptab", m),
    mark = (r, c) => {
      tab.querySelectorAll(".dok,.dbad,.dbef,.daft").forEach(o => o.classList
        .remove("dok", "dbad", "dbef", "daft"));
      r?.classList.add(c);
    };
  let drag = null,
    bad = "",
    zone = null;
  tab.ondragstart = e => {
    const r = e.target.closest?.("[data-row]");
    if (!r) return;
    drag = T.find(x => x.id == r.dataset.row);
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", drag.id);
    tab.classList.add("dragging");
  };
  tab.ondragover = e => {
    if (!drag) return;
    bad = "";
    zone = null;
    const ps = e.target.closest(".psec");
    if (ps) {
      if (drag.kind == "project") return mark();
      zone = {
        out: 1
      };
      e.preventDefault();
      return mark(ps, "dok");
    }
    const r = e.target.closest("[data-row]"),
      to = r && T.find(x => x.id == r.dataset.row);
    if (!to || to.id == drag.id) return mark();
    const b = r.getBoundingClientRect(),
      after = e.clientY > b.top + b.height / 2;
    if (to.kind == PK[drag.kind]) zone = {
      to,
      in: 1
    };
    else if (bad = besideErr(drag, to)) return mark(r, "dbad");
    else zone = {
      to,
      after
    };
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    mark(r, zone.in ? "dok" : after ? "daft" : "dbef");
  };
  tab.ondragleave = e => {
    if (!tab.contains(e.relatedTarget)) {
      bad = "";
      zone = null;
      mark();
    }
  };
  tab.ondragend = e => {
    mark();
    tab.classList.remove("dragging");
    if (bad && e.dataTransfer.dropEffect == "none") flash(kt(bad), 1);
    drag = null;
    bad = "";
  };
  tab.ondrop = async e => {
    e.preventDefault();
    mark();
    const x = drag,
      z = zone;
    if (!z) return;
    try {
      if (z.in) {
        if (x.parent == z.to.id) return;
        openT.add(z.to.id);
        localStorage.openT = JSON.stringify([...
        openT]); // open the new parent so the moved item stays in sight
        await api("POST", "/api/tasks", {
          id: x.id,
          parent: z.to.id
        });
      } else if (z.out) {
        if (isLoose(x)) return;
        await api("POST", "/api/tasks", {
          id: x.id,
          parent: ""
        });
      } else await placeBeside(x, z.to, z.after);
    } catch (err) {
      flash(err.message, 1);
    }
    load();
  };
}
