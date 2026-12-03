/* ---------- board ---------- */
function page(m) {
  const lim = S.settings.completed_limit,
    when = x => x.completed_at;
  m.innerHTML =
    `${searchBox()}<div class="board">${S.statuses.map(s=>{let l=T.filter(x=>x.status==s&&!x.cleared&&(x.kind!="todo"||S.settings.todos_on_board)&&findTask(F.q,x));const n=l.length,done=s=="Completed";
      l=done?l.sort(pinFirst((a,b)=>when(b).localeCompare(when(a)))).slice(0,lim):l.sort(pinFirst(byPrio));
      return `<div class="col" data-s="${s}"><h3>${t(s)} <span class="cnt">${n}</span>${tip(kt("info_"+s).replace("{n}",lim),undefined,done,{Waitlist:"newtask:set-ready",Ready:"newtask:set-ready",Completed:"board:set-completed"}[s])}${done?`<span class="sp"></span>${clearBtn()}`:""}</h3>${done?clearBar():""}
      ${done&&n>lim?`<p class="count">${t("completed_showing").replace("{n}",lim).replace("{total}",n)}</p>`:""}${l.map(x=>card(x,1)).join("")}</div>`}).join("")}</div>`;
  bindSearch();
  board(m);
}

function board(m) {
  let drag;
  m.querySelectorAll(".card[draggable]").forEach(c => c.ondragstart = () =>
    drag = c.dataset.id);
  m.querySelectorAll(".col").forEach(c => {
    c.ondragover = e => {
      e.preventDefault();
      c.classList.add("over");
    };
    c.ondragleave = () => c.classList.remove("over");
    c.ondrop = async e => {
      e.preventDefault();
      if (drag) {
        const x = T.find(y => y.id == drag);
        await api("POST", "/api/tasks", {
          id: drag,
          status: c.dataset.s
        });
        if (c.dataset.s == "Completed" && x && x.status != "Completed") // same as Mark done: a puff for a todo, poppers for the rest
          x.kind == "todo" ? confetti(e.clientX, e.clientY) : confetti();
        load();
      }
    };
  });
}
