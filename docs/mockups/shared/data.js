// Shared made-up sample data and small SVG chart helpers for the three mockups.
// Every company and person here is invented. "Today" is Wed Dec 2, 2026.

window.MOCK = (() => {
  const stages = [
    { key: "new", name: "New", prob: 10, color: "#06D6A0", text: "#04785A" },
    { key: "qualified", name: "Qualified", prob: 25, color: "#FFC145", text: "#8F6100" },
    { key: "proposal", name: "Proposal", prob: 50, color: "#F78C6B", text: "#B5492A" },
    { key: "negotiation", name: "Negotiation", prob: 75, color: "#118AB2", text: "#0C7191" },
    { key: "won", name: "Won", prob: 100, color: "#073B4C", text: "#073B4C" },
    { key: "lost", name: "Lost", prob: 0, color: "#EF476F", text: "#C93357" },
  ];

  // Revenue won by month, Jan to Dec 2026 (Dec is month to date).
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const revenue = [48500, 62000, 41200, 75800, 68400, 92300, 81000, 104500, 96200, 118700, 131400, 54800];
  const wonCount = [4, 5, 3, 6, 5, 5, 5, 7, 6, 8, 9, 4];
  const lostCount = [2, 3, 2, 2, 3, 2, 3, 2, 4, 3, 2, 1];

  // Range: last 6 months (Jul to Dec).
  const range = { label: "Last 6 months", from: 6, to: 12 };
  const sum = (a) => a.reduce((x, y) => x + y, 0);
  const rRev = revenue.slice(6), pRev = revenue.slice(0, 6);
  const rWon = wonCount.slice(6), pWon = wonCount.slice(0, 6);
  const rLost = lostCount.slice(6), pLost = lostCount.slice(0, 6);
  const kpis = {
    revenueWon: sum(rRev), revenueWonPrev: sum(pRev),
    dealsWon: sum(rWon), dealsWonPrev: sum(pWon),
    winRate: Math.round((100 * sum(rWon)) / (sum(rWon) + sum(rLost))),
    winRatePrev: Math.round((100 * sum(pWon)) / (sum(pWon) + sum(pLost))),
  };

  const D = (name, org, value, close, opts = {}) => ({ name, org, value, close, ...opts });
  const columns = {
    new: [
      D("Fleet tracking pilot", "Bluefin Freight", 24000, "Jan 29, 2027", { contact: "Rosa Iglesias" }),
      D("Campus Wi-Fi refresh", "Oakridge Schools", 42000, "Feb 12, 2027", { contact: "Owen Carter" }),
      D("Data warehouse audit", "Sundial Analytics", 12000, "Jan 15, 2027", { contact: "Leah Park" }),
      D("Kitchen inventory system", "Copperline Foods", 31500, "Mar 3, 2027", { contact: "Sam Okafor" }),
      D("Patient portal phase 1", "Brightwater Clinics", 38000, "Feb 26, 2027"),
      D("Advisory CRM seats", "Alder & Finch Advisory", 9500, "Jan 22, 2027"),
      D("Cold chain sensors", "Halden Logistics", 21000, "Mar 18, 2027"),
      D("Front desk tablets", "Pinecrest Hotels", 8000, "Jan 8, 2027"),
    ],
    qualified: [
      D("Clinic scheduling", "Marlow Dental Group", 18500, "Dec 18, 2026", { contact: "Dana Whitfield" }),
      D("Route planning, year 2", "Halden Logistics", 46000, "Jan 9, 2027", { contact: "Marcus Lee" }),
      D("Machine uptime dashboard", "Ferrous Works", 52000, "Feb 4, 2027", { contact: "Tom Becker" }),
      D("Supplier portal", "Copperline Foods", 33000, "Jan 21, 2027"),
      D("Learning platform pilot", "Oakridge Schools", 27000, "Jan 30, 2027"),
      D("Reporting add-on", "Sundial Analytics", 38000, "Feb 19, 2027"),
    ],
    proposal: [
      D("Warehouse racking upgrade", "Ferrous Works", 58000, "Nov 20, 2026", { late: true, contact: "Tom Becker" }),
      D("Telehealth rollout", "Brightwater Clinics", 74000, "Dec 22, 2026", { contact: "Priya Raman" }),
      D("Loyalty program build", "Pinecrest Hotels", 61000, "Jan 14, 2027"),
      D("Customs paperwork module", "Bluefin Freight", 43000, "Dec 30, 2026"),
      D("Brand refresh retainer", "Alder & Finch Advisory", 32000, "Jan 6, 2027"),
    ],
    negotiation: [
      D("Guest app rollout", "Pinecrest Hotels", 66000, "Nov 28, 2026", { late: true, contact: "Ana Duarte" }),
      D("Multi-site licence", "Marlow Dental Group", 48000, "Dec 11, 2026", { contact: "Dana Whitfield" }),
      D("Analytics enterprise tier", "Sundial Analytics", 59000, "Dec 19, 2026", { contact: "Leah Park" }),
      D("Food safety audit tool", "Copperline Foods", 24000, "Dec 9, 2026"),
    ],
    won: [
      D("Route planning licence", "Halden Logistics", 36400, "Dec 1, 2026"),
      D("Student records migration", "Oakridge Schools", 18400, "Nov 26, 2026"),
      D("Production line sensors", "Ferrous Works", 64000, "Nov 19, 2026"),
      D("Booking engine", "Pinecrest Hotels", 41000, "Nov 12, 2026"),
    ],
    lost: [
      D("POS replacement", "Copperline Foods", 29000, "Nov 24, 2026"),
      D("Dental imaging archive", "Marlow Dental Group", 22500, "Oct 30, 2026"),
      D("Freight marketplace", "Bluefin Freight", 35000, "Oct 8, 2026"),
    ],
  };
  // Column totals. Open columns show every deal; Won and Lost show the last 90 days.
  const totals = {};
  for (const s of stages) {
    const list = columns[s.key];
    const value = sum(list.map((d) => d.value));
    totals[s.key] = { count: list.length, value, expected: Math.round((value * s.prob) / 100) };
  }
  // Won and Lost over the last 90 days hold more than the cards drawn here.
  totals.won = { count: 26, value: 398900, expected: 398900 };
  totals.lost = { count: 6, value: 141500, expected: 0 };
  const open = ["new", "qualified", "proposal", "negotiation"];
  const pipeline = {
    count: sum(open.map((k) => totals[k].count)),
    value: sum(open.map((k) => totals[k].value)),
    expected: sum(open.map((k) => totals[k].expected)),
  };
  for (const s of stages) for (const d of columns[s.key]) d.prob = s.prob;

  // Funnel: value of deals created in the range that reached each stage.
  const funnel = [
    { key: "new", value: 1420000, count: 68 },
    { key: "qualified", value: 1050000, count: 49 },
    { key: "proposal", value: 812000, count: 36 },
    { key: "negotiation", value: 640000, count: 27 },
    { key: "won", value: 486000, count: 22 },
  ];

  const followUps = [
    { text: "Call Dana Whitfield about renewal terms", who: "Marlow Dental Group", due: "Nov 27", overdue: true, kind: "call" },
    { text: "Send revised proposal", who: "Warehouse racking upgrade", due: "Nov 30", overdue: true, kind: "email" },
    { text: "Demo for the IT team", who: "Oakridge Schools", due: "Dec 3", kind: "note" },
    { text: "Check budget sign-off with Priya Raman", who: "Telehealth rollout", due: "Dec 4", kind: "call" },
    { text: "Email contract draft", who: "Guest app rollout", due: "Dec 8", kind: "email" },
  ];

  const activity = [
    { kind: "stage", text: "Guest app rollout moved from Proposal to Negotiation", when: "2 hours ago", stage: "negotiation" },
    { kind: "call", text: "Call with Marcus Lee about route planning, year 2", when: "Today, 10:15 AM" },
    { kind: "stage", text: "Route planning licence moved from Negotiation to Won", when: "Yesterday", stage: "won" },
    { kind: "status", text: "Marcus Lee became a customer: Route planning licence won", when: "Yesterday" },
    { kind: "note", text: "Telehealth rollout: legal wants a data processing addendum", when: "Nov 30" },
    { kind: "email", text: "Sent pricing to Leah Park", when: "Nov 29" },
  ];

  return { stages, months, revenue, wonCount, lostCount, range, kpis, columns, totals, pipeline, funnel, followUps, activity, today: "Wednesday, December 2" };
})();

window.FMT = {
  money: (v) => "$" + Math.round(v).toLocaleString("en-US"),
  short: (v) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 1 }).format(v),
  pct: (v) => v + "%",
  delta: (now, prev) => {
    const p = Math.round(((now - prev) / prev) * 100);
    return (p >= 0 ? "+" : "−") + Math.abs(p) + "%";
  },
};

// ---------- SVG helpers ----------
window.CHART = (() => {
  const NS = "http://www.w3.org/2000/svg";
  const el = (tag, attrs = {}, parent) => {
    const n = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    if (parent) parent.appendChild(n);
    return n;
  };
  const title = (node, text) => { el("title", {}, node).textContent = text; };
  // Bar rounded at the data end (top), square at the baseline.
  const topBar = (x, y, w, h, r = 4) => {
    r = Math.min(r, w / 2, h);
    return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
  };
  // Horizontal bar rounded at the right end.
  const rightBar = (x, y, w, h, r = 4) => {
    r = Math.min(r, h / 2, w);
    return `M${x},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h - r}Q${x + w},${y + h} ${x + w - r},${y + h}H${x}Z`;
  };

  function niceMax(v) {
    const p = Math.pow(10, Math.floor(Math.log10(v)));
    for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= v) return m * p;
    return v;
  }

  // Line + light area: revenue won per month.
  function line(svg, o) {
    const { w, h, labels, values, stroke = "#04785A", area = "#06D6A0", ink = "#073B4C", muted = "#4F6F7A", grid = "#E3EAEC", partialLast = true } = o;
    svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
    const m = { l: 52, r: 16, t: 16, b: 28 };
    const iw = w - m.l - m.r, ih = h - m.t - m.b;
    const max = niceMax(Math.max(...values) * 1.1);
    const x = (i) => m.l + (iw * i) / (values.length - 1);
    const y = (v) => m.t + ih - (ih * v) / max;
    const id = "g" + Math.random().toString(36).slice(2);
    const defs = el("defs", {}, svg);
    const lg = el("linearGradient", { id, x1: 0, x2: 0, y1: 0, y2: 1 }, defs);
    el("stop", { offset: "0%", "stop-color": area, "stop-opacity": 0.28 }, lg);
    el("stop", { offset: "100%", "stop-color": area, "stop-opacity": 0 }, lg);
    for (let k = 0; k <= 4; k++) {
      const v = (max * k) / 4;
      el("line", { x1: m.l, x2: w - m.r, y1: y(v), y2: y(v), stroke: grid, "stroke-width": 1 }, svg);
      const t = el("text", { x: m.l - 8, y: y(v) + 4, "text-anchor": "end", fill: muted, "font-size": 11, class: "mono" }, svg);
      t.textContent = FMT.short(v);
    }
    labels.forEach((lab, i) => {
      const t = el("text", { x: x(i), y: h - 8, "text-anchor": "middle", fill: muted, "font-size": 11 }, svg);
      t.textContent = lab;
    });
    const n = values.length;
    const solid = partialLast ? n - 1 : n;
    const pts = values.map((v, i) => `${x(i)},${y(v)}`);
    el("path", { d: `M${pts.join("L")}L${x(n - 1)},${y(0)}L${x(0)},${y(0)}Z`, fill: `url(#${id})` }, svg);
    el("path", { d: `M${pts.slice(0, solid).join("L")}`, fill: "none", stroke, "stroke-width": 2, "stroke-linejoin": "round", "stroke-linecap": "round" }, svg);
    if (partialLast) el("path", { d: `M${pts[n - 2]}L${pts[n - 1]}`, fill: "none", stroke, "stroke-width": 2, "stroke-dasharray": "4 4" }, svg);
    values.forEach((v, i) => {
      const c = el("circle", { cx: x(i), cy: y(v), r: i === n - 2 ? 5 : 3.5, fill: "#fff", stroke, "stroke-width": 2 }, svg);
      title(c, `${labels[i]}${partialLast && i === n - 1 ? " (to date)" : ""}: ${FMT.money(v)}`);
    });
    // Direct label on the best full month.
    const bi = n - 2;
    const t = el("text", { x: x(bi), y: y(values[bi]) - 12, "text-anchor": "middle", fill: ink, "font-size": 12, "font-weight": 600, class: "mono" }, svg);
    t.textContent = FMT.short(values[bi]);
  }

  // Grouped bars: won and lost deals per month.
  function bars(svg, o) {
    const { w, h, labels, a, b, ca = "#06D6A0", cb = "#EF476F", muted = "#4F6F7A", grid = "#E3EAEC", ink = "#073B4C" } = o;
    svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
    const m = { l: 28, r: 8, t: 12, b: 28 };
    const iw = w - m.l - m.r, ih = h - m.t - m.b;
    const max = Math.max(...a, ...b) + 2;
    const y = (v) => m.t + ih - (ih * v) / max;
    for (let k = 0; k <= max; k += 2) {
      el("line", { x1: m.l, x2: w - m.r, y1: y(k), y2: y(k), stroke: grid }, svg);
      const t = el("text", { x: m.l - 8, y: y(k) + 4, "text-anchor": "end", fill: muted, "font-size": 11, class: "mono" }, svg);
      t.textContent = k;
    }
    const gw = iw / labels.length, bw = Math.min(18, gw / 3.2);
    labels.forEach((lab, i) => {
      const cx = m.l + gw * i + gw / 2;
      const pa = el("path", { d: topBar(cx - bw - 1, y(a[i]), bw, y(0) - y(a[i])), fill: ca }, svg);
      title(pa, `${lab}: ${a[i]} won`);
      const pb = el("path", { d: topBar(cx + 1, y(b[i]), bw, y(0) - y(b[i])), fill: cb }, svg);
      title(pb, `${lab}: ${b[i]} lost`);
      const ta = el("text", { x: cx - bw / 2 - 1, y: y(a[i]) - 5, "text-anchor": "middle", fill: ink, "font-size": 10, class: "mono" }, svg);
      ta.textContent = a[i];
      const t = el("text", { x: cx, y: h - 8, "text-anchor": "middle", fill: muted, "font-size": 11 }, svg);
      t.textContent = lab;
    });
  }

  return { el, title, topBar, rightBar, line, bars, niceMax };
})();

window.stageOf = (k) => MOCK.stages.find((s) => s.key === k);
