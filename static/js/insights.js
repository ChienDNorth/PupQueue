/* ---------- insights: totals and charts of the logged work, money earned, sources and customers ---------- */
let iv = kept("IV", {
  range: "30d",
  from: "",
  to: "",
  cur: "",
  by: "net",
  measure: "time"
});
const addD = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const day0 = k => {
  const [y, m, d] = k.split("-").map(Number);
  return new Date(y, m - 1, d);
};
// the period shown, [a, b): b is the midnight after its last day
function period() {
  const today = new Date(new Date().setHours(0, 0, 0, 0)),
    b = addD(today, 1);
  if (iv.range == "7d") return [addD(today, -6), b];
  if (iv.range == "12m") return [new Date(today.getFullYear(), today.getMonth() - 11, 1), b];
  if (iv.range == "custom" && iv.from && iv.to) {
    const [x, y] = [iv.from, iv.to].sort();
    return [day0(x), addD(day0(y), 1)];
  }
  return [addD(today, -29), b];
}
// chart columns: days up to two months, then months up to three years, then years
function buckets(a, b) {
  const unit = (b - a) / 864e5 <= 62 ? "d" : (b - a) / 864e5 <= 1100 ? "m" : "y",
    next = d => unit == "d" ? addD(d, 1) : unit == "m" ? new Date(d.getFullYear(), d.getMonth() + 1, 1) : new Date(d.getFullYear() + 1, 0, 1),
    l = [];
  for (let d = unit == "d" ? a : unit == "m" ? new Date(a.getFullYear(), a.getMonth(), 1) : new Date(a.getFullYear(), 0, 1); d < b; d = next(d))
    l.push({
      d,
      a: Math.max(d, a),
      b: Math.min(next(d), b)
    });
  return {
    unit,
    l
  };
}
console.assert(buckets(new Date(2026, 0, 30), new Date(2026, 1, 2)).l.length == 3 && buckets(new Date(2025, 11, 15), new Date(2026, 1, 2)).unit == "d" &&
  buckets(new Date(2025, 11, 15), new Date(2026, 3, 2)).l.length == 5, "buckets");
// a job is an item with a price or client information; the items inside it count toward the outermost one
const clientKeys = x => [x.client_name.trim() && "n:" + x.client_name.trim().toLowerCase(), x.client_email.trim() && "e:" + x.client_email.trim().toLowerCase(),
  ...safe(x.client_socials).filter(s => s.handle?.trim()).map(s => `s:${s.net.toLowerCase()}:${s.handle.trim().toLowerCase()}`)
].filter(Boolean);
const isJob = x => !!(x.price || x.paid_amount || clientKeys(x).length);
// jobs sharing a name, email or social media handle (directly or through another job) belong to one customer; returns job id -> customer key
function customerOf(jobs) {
  const up = {},
    find = k => up[k] == k ? k : up[k] = find(up[k]),
    out = {};
  for (const x of jobs) {
    const ks = clientKeys(x);
    ks.forEach(k => up[k] ??= k);
    ks.forEach(k => up[find(k)] = find(ks[0]));
  }
  for (const x of jobs) {
    const ks = clientKeys(x);
    if (ks.length) out[x.id] = find(ks[0]);
  }
  return out;
}
{
  const j = (id, name, email, socials = []) => ({
      id,
      client_name: name,
      client_email: email,
      client_socials: JSON.stringify(socials)
    }),
    c = customerOf([j(1, "Ann", "a@x.com"), j(2, "", "A@x.com ", [{
      net: "QQ",
      handle: "123"
    }]), j(3, "Bo", "", [{
      net: "qq",
      handle: "123"
    }]), j(4, "Cy", "c@x.com"), j(5, "", "")]);
  console.assert(c[1] == c[2] && c[2] == c[3] && c[4] != c[1] && !(5 in c), "customers");
}
// everything the page shows for [a, b); prev = the same length just before, for the change
function crunch(a, b) {
  const byId = new Map(T.map(x => [x.id, x])),
    chain = id => {
      const l = [];
      for (let x = byId.get(id); x && l.length < 50; x = byId.get(x.parent)) l.push(x);
      return l;
    },
    jobOf = id => chain(id).filter(isJob).at(-1),
    within = v => {
      const d = new Date(v);
      return d >= a && d < b;
    };
  const work = R.filter(r => !r.plan).map(r => ({
      r,
      s: Math.max(new Date(r.start), a),
      e: Math.min(r.end ? new Date(r.end) : Date.now(), b)
    })).filter(w => w.e > w.s),
    paid = T.filter(x => x.paid && within(x.paid_time || x.completed_at || x.created)).map(x => ({
      x,
      at: new Date(x.paid_time || x.completed_at || x.created),
      cur: cur(x),
      amt: +(x.paid_amount || x.price) || 0
    })).filter(p => p.amt),
    jobs = new Set([...work.map(w => jobOf(w.r.item)), ...paid.map(p => jobOf(p.x.id)), ...T.filter(x => x.completed_at && within(x.completed_at)).map(x => jobOf(x.id))].filter(Boolean)),
    earned = {};
  paid.forEach(p => earned[p.cur] = (earned[p.cur] || 0) + p.amt);
  return {
    work,
    paid,
    jobs,
    earned,
    jobOf,
    chain,
    secs: work.reduce((s, w) => s + (w.e - w.s) / 1000, 0)
  };
}
const money = (n, c, compact) => {
  try {
    return new Intl.NumberFormat(loc(), {
      style: "currency",
      currency: c,
      notation: compact ? "compact" : "standard",
      maximumFractionDigits: compact || n % 1 == 0 ? 0 : 2
    }).format(n);
  } catch {
    return `${n} ${c}`;
  }
};
// a round top for the y axis with 4 or fewer steps
const niceTop = max => {
  if (!(max > 0)) return [1, 1];
  const raw = max / 4,
    p = 10 ** Math.floor(Math.log10(raw)),
    step = [1, 2, 2.5, 5, 10].map(m => m * p).find(s => s >= raw);
  return [step * Math.ceil(max / step - 1e-9), step];
};
console.assert(niceTop(7).join() == "8,2" && niceTop(100).join() == "100,25" && niceTop(0).join() == "1,1", "niceTop");
// worked time in hours, never days: 30h, not 1d6h
const hrs = h => {
  const m = Math.round(h * 60);
  return m < 60 ? m + "min" : Math.floor(m / 60) + "h" + (m % 60 ? m % 60 + "min" : "");
};
const secs = s => hrs(s / 3600);
// a column chart; each column shows its value on hover or keyboard focus
function columns(bs, vals, fmtAxis, fmtVal, label) {
  const [top, step] = niceTop(Math.max(...vals)),
    every = Math.ceil(bs.l.length / 12),
    name = d => bs.unit == "y" ? String(d.getFullYear()) : bs.unit == "m" ? d.toLocaleDateString(loc(), {
      month: "short",
      ...(bs.l[0].d.getFullYear() != bs.l.at(-1).d.getFullYear() && {
        year: "2-digit"
      })
    }) : bs.l.length <= 7 ? d.toLocaleDateString(loc(), {
      weekday: "short",
      day: "numeric"
    }) : d.toLocaleDateString(loc(), {
      month: "short",
      day: "numeric"
    }),
    full = d => bs.unit == "d" ? fmtD(d) : name(d);
  return `<div class="cc" role="list" aria-label="${esc(label)}"><div class="cgridl" aria-hidden="true">${[...Array(Math.round(top/step)+1)].map((_,i)=>`<span style="bottom:${i*step/top*100}%"><em>${esc(fmtAxis(i*step))}</em></span>`).join("")}</div>
    <div class="ccols" style="--n:${bs.l.length}">${bs.l.map((k,i)=>`<div class="ccol" role="listitem" tabindex="0" data-tip="${esc(full(k.d))}\n${esc(fmtVal(vals[i]))}" aria-label="${esc(full(k.d)+": "+fmtVal(vals[i]))}">
      <i style="height:${vals[i]?`max(2px,${vals[i]/top*100}%)`:0}"></i><small>${i%every?"":esc(name(k.d))}</small></div>`).join("")}</div></div>`;
}
const tile = (label, value, sub, now, before) => {
  const ch = before > 0 && Math.round((now - before) / before * 100);
  return `<div class="itile"><small>${label}</small><b>${value}</b>${before>0?`<span class="delta ${ch>0?"up":ch<0?"down":""}">${ch>0?"▲":ch<0?"▼":"="} ${Math.abs(ch)}% <span>${t("ins_vs_prev")}</span></span>`:""}${sub?`<span class="isub">${sub}</span>`:""}</div>`;
};

function page(m) {
  const [a, b] = period(),
    c = crunch(a, b),
    p = crunch(new Date(a - (b - a)), a),
    bs = buckets(a, b),
    curs = Object.keys(c.earned).sort((x, y) => c.earned[y] - c.earned[x]),
    cu = curs.includes(iv.cur) ? iv.cur : curs[0] || defCur();
  // Earned shows every currency: the ones ticked in Settings (all when none is) open, the rest folded until pointed at
  const pick = S.settings.insight_currencies,
    fold = curs.filter(k => pick.length && !pick.includes(k)),
    open = curs.filter(k => !fold.includes(k)),
    shown = open.length ? open : [pick.find(k => !curs.includes(k)) || cu],
    earnedAll = [...shown, ...fold].map(k => money(c.earned[k] || 0, k)),
    earnedHtml = `<span class="imoney" tabindex="0" aria-label="${esc(earnedAll.join(", "))}">${shown.map(k=>`<span>${money(c.earned[k]||0,k)}</span>`).join("")}${fold.map(k=>`<span class="fold">${money(c.earned[k],k)}</span>`).join("")}${fold.length?`<em aria-hidden="true">+${fold.length}</em>`:""}</span>`;
  // the columns' values: hours worked and money earned per column
  const hours = bs.l.map(k => c.work.reduce((s, w) => s + Math.max(0, Math.min(w.e, k.b) - Math.max(w.s, k.a)), 0) / 36e5),
    earn = bs.l.map(k => c.paid.filter(q => q.cur == cu && q.at >= k.a && q.at < k.b).reduce((s, q) => s + q.amt, 0));
  // where the work comes from: per platform (the client's first social media, from their earliest job that has one) or drawing type
  const allJobs = T.filter(x => isJob(x) && c.jobOf(x.id) == x),
    custOf = customerOf(allJobs),
    netOf = {};
  [...allJobs].sort((x, y) => x.created.localeCompare(y.created)).forEach(x => {
    const n = safe(x.client_socials).find(s => s.net && s.handle?.trim())?.net;
    if (n) netOf[custOf[x.id]] ??= n;
  });
  const none = t("ins_no_source"),
    src = x => !x ? t("ins_no_job") : iv.by == "net" ? netOf[custOf[x.id]] || none : x.type || none,
    rows = {},
    row = k => rows[k] ??= {
      k,
      time: 0,
      jobs: 0,
      money: 0
    };
  c.work.forEach(w => row(src(c.jobOf(w.r.item))).time += (w.e - w.s) / 1000);
  c.jobs.forEach(j => row(src(j)).jobs++);
  c.paid.filter(q => q.cur == cu).forEach(q => row(src(c.jobOf(q.x.id))).money += q.amt);
  const srcRows = Object.values(rows).filter(r => r[iv.measure]).sort((x, y) => y[iv.measure] - x[iv.measure]),
    srcTotal = srcRows.reduce((s, r) => s + r[iv.measure], 0);
  // customers who had a job in the period; returning = two or more jobs in all
  const cust = {};
  allJobs.forEach(x => {
    const k = custOf[x.id];
    if (!k) return;
    const o = cust[k] ??= {
      name: "",
      all: 0,
      jobs: 0,
      time: 0,
      money: 0
    };
    o.name ||= x.client_name.trim(); // a name from any of their jobs beats an email or handle
    o.alt ||= x.client_email.trim() || safe(x.client_socials).filter(s => s.handle?.trim()).map(s => `${s.net}: ${s.handle}`)[0];
    o.all++;
    if (c.jobs.has(x)) o.jobs++;
  });
  c.work.forEach(w => {
    const j = c.jobOf(w.r.item);
    if (j && custOf[j.id]) cust[custOf[j.id]].time += (w.e - w.s) / 1000;
  });
  c.paid.filter(q => q.cur == cu).forEach(q => {
    const j = c.jobOf(q.x.id);
    if (j && custOf[j.id]) cust[custOf[j.id]].money += q.amt;
  });
  const custs = Object.values(cust).filter(o => o.jobs).sort((x, y) => y.money - x.money || y.time - x.time || y.jobs - x.jobs),
    back = custs.filter(o => o.all > 1).length,
    done = [...c.jobs].filter(x => x.completed_at && new Date(x.completed_at) >= a && new Date(x.completed_at) < b).length;
  const seg = (id, opts, v) => `<div class="iseg" role="group" id="${id}">${opts.map(([k,l])=>`<button type="button" data-k="${k}" class="${k==v?"on":""}" aria-pressed="${k==v}">${esc(l)}</button>`).join("")}</div>`,
    title = new Intl.DateTimeFormat(loc(), {
      year: "numeric",
      month: "short",
      day: "numeric"
    }).formatRange(a, addD(b, -1)),
    empty = `<p class="iempty">${t("ins_empty")}</p>`;
  m.innerHTML = `<div class="ins">
    <div class="itool"><h2>${t("insights")}</h2><span class="count">${esc(title)}</span>${tip(kt("ins_info"))}<span class="sp"></span>
      ${seg("irange",[["7d",t("ins_7d")],["30d",t("ins_30d")],["12m",t("ins_12m")],["custom",t("ins_custom")]],iv.range)}
      ${iv.range=="custom"?`<label class="idate">${t("ins_from")} <input type="date" id="ifrom" value="${ymd(a)}"></label><label class="idate">${t("ins_to")} <input type="date" id="ito" value="${ymd(addD(b,-1))}"></label>`:""}
      ${curs.length>1?`<label class="idate">${t("currency")} ${sl("icur",curs.map(k=>[k,k]),cu)}</label>`:""}</div>
    <div class="itiles">
      ${tile(t("ins_time"),secs(c.secs),"",c.secs,p.secs)}
      ${tile(t("ins_earned"),earnedHtml,"",c.earned[cu]||0,p.earned[cu]||0)}
      ${tile(t("ins_jobs"),c.jobs.size,t("ins_jobs_done").replace("{n}",done),c.jobs.size,p.jobs.size)}
      ${tile(t("ins_returning"),back,t("ins_returning_of").replace("{n}",back).replace("{total}",custs.length))}
    </div>
    <div class="igrid">
      <section class="ipanel"><h3>${t("ins_time")}</h3>${c.secs?columns(bs,hours,hrs,hrs,t("ins_time")):empty}</section>
      <section class="ipanel"><h3>${t("ins_earned")} <span class="count">${esc(cu)}</span></h3>${curs.length?columns(bs,earn,v=>money(v,cu,1),v=>money(v,cu),t("ins_earned")):empty}</section>
      <section class="ipanel"><div class="ihead"><h3>${t("ins_sources")}</h3>${seg("iby",[["net",t("ins_platform")],["type",t("type")]],iv.by)}<span class="sp"></span>${seg("imeasure",[["time",t("ins_time")],["jobs",t("ins_jobs")],["money",t("ins_earned")]],iv.measure)}</div>
        ${srcRows.length?`<table class="itab"><thead><tr><th>${iv.by=="net"?t("ins_platform"):t("type")}</th><th class="ishare">${t("ins_share")}</th><th>${t("ins_time")}</th><th>${t("ins_jobs")}</th><th>${t("ins_earned")}</th></tr></thead>
        <tbody>${srcRows.map(r=>`<tr><th scope="row">${esc(r.k)}</th><td class="ishare"><span class="hbar"><i style="width:${r[iv.measure]/srcRows[0][iv.measure]*100}%"></i></span><b>${Math.round(r[iv.measure]/srcTotal*100)}%</b></td><td>${secs(r.time)}</td><td>${r.jobs}</td><td>${money(r.money,cu)}</td></tr>`).join("")}</tbody></table>`:empty}</section>
      <section class="ipanel"><h3>${t("ins_customers")}</h3>
        ${custs.length?`<table class="itab"><thead><tr><th>${t("ins_customer")}</th><th>${t("ins_jobs")}</th><th>${t("ins_jobs_all")}</th><th>${t("ins_time")}</th><th>${t("ins_earned")}</th></tr></thead>
        <tbody>${custs.map(o=>`<tr><th scope="row">${esc(o.name||o.alt)}${o.all>1?` ${chip(t("ins_returning_badge"),"ok")}`:""}</th><td>${o.jobs}</td><td>${o.all}</td><td>${secs(o.time)}</td><td>${money(o.money,cu)}</td></tr>`).join("")}</tbody></table>`:empty}</section>
    </div></div><div id="itip" class="itip" role="presentation" hidden></div>`;
  const set = (k, v) => {
    iv[k] = v;
    keep("IV", iv);
    render();
  };
  [
    ["irange", "range"],
    ["iby", "by"],
    ["imeasure", "measure"]
  ].forEach(([id, k]) => $("#" + id).onclick = e => {
    const btn = e.target.closest("[data-k]");
    if (!btn) return;
    if (k == "range" && btn.dataset.k == "custom" && !iv.from) Object.assign(iv, {
      from: ymd(a),
      to: ymd(addD(b, -1))
    });
    set(k, btn.dataset.k);
  });
  [
    ["#ifrom", "from"],
    ["#ito", "to"]
  ].forEach(([s, k]) => $(s) && ($(s).onchange = e => e.target.value && set(k, e.target.value)));
  $("#icur") && ($("#icur").onchange = e => set("cur", e.target.value));
  m.querySelectorAll(".imoney").forEach(e => e.classList.toggle("cut", e.scrollWidth > e.clientWidth)); // too wide for the tile: fade the end
  const tipEl = $("#itip"),
    show = e => {
      const c = e.target.closest?.("[data-tip]");
      if (!c) return tipEl.hidden = true;
      const [h, v] = c.dataset.tip.split("\n"),
        r = c.getBoundingClientRect();
      tipEl.innerHTML = `<small>${esc(h)}</small><b>${esc(v)}</b>`;
      tipEl.hidden = false;
      tipEl.style.left = Math.min(Math.max(8, r.left + r.width / 2 - tipEl.offsetWidth / 2), innerWidth - tipEl.offsetWidth - 8) + "px";
      tipEl.style.top = Math.max(8, r.bottom - $("i", c).offsetHeight - tipEl.offsetHeight - 8) + "px";
    };
  m.querySelectorAll(".cc").forEach(cc => {
    cc.onpointerover = cc.onfocusin = show;
    cc.onpointerleave = cc.onfocusout = () => tipEl.hidden = true;
  });
}
