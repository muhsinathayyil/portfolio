// WasteWise demo. All numbers come from data.json, produced by src/wastewise/export_demo.py.
// The page only filters them and, in the simulator, re-applies the buffer you choose.
(async function () {
  const D = await (await fetch("data.json")).json();
  const $ = (s) => document.querySelector(s);
  const fmt = (n, d = 0) => Number(n).toLocaleString("en-US", { maximumFractionDigits: d, minimumFractionDigits: d });
  const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
  const METHODS = D.methods;                       // key -> label
  const KEYS = Object.keys(METHODS);
  const LABEL_TO_KEY = Object.fromEntries(Object.entries(METHODS).map(([k, v]) => [v, k]));

  // History rows -> objects
  const cols = D.history.columns;
  const rows = D.history.rows.map((r) => Object.fromEntries(cols.map((c, i) => [c, r[i]])));
  const itemInfo = Object.fromEntries(D.items.map((i) => [i.item_id, i]));
  const testRows = rows.filter((r) => r.date >= D.test_start && r[KEYS[0]] != null);

  let branch = 1;
  let charts = {};

  // ---------- Branch picker and tabs ----------
  const sel = $("#branch");
  D.branches.forEach((b) => sel.add(new Option(b.branch_name, b.branch_id)));
  sel.addEventListener("change", () => { branch = Number(sel.value); renderAll(); });

  document.querySelectorAll(".tabs button").forEach((btn) =>
    btn.addEventListener("click", () => {
      document.querySelectorAll(".tabs button").forEach((b) => b.setAttribute("aria-selected", b === btn));
      document.querySelectorAll(".panel").forEach((p) => (p.hidden = p.id !== "tab-" + btn.dataset.tab));
      try { localStorage.setItem("ww-tab", btn.dataset.tab); } catch (e) {}
      renderAll();
    })
  );
  // ---------- Tomorrow's plan ----------
  function renderPlan() {
    const p = D.plans[branch];
    const d = new Date(p.date + "T00:00:00");
    $("#plan-date").textContent = d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
    const pre = p.items.filter((i) => i.preparation_type === "pre_prepared");
    const toOrder = p.ingredients.filter((i) => i.status === "ORDER").length;
    $("#plan-kpis").innerHTML = `
      <div class="kpi"><b>${fmt(pre.reduce((s, i) => s + i.prepare, 0))}</b><span>units to prepare</span></div>
      <div class="kpi"><b>${fmt(p.items.filter((i) => i.preparation_type !== "pre_prepared").reduce((s, i) => s + i.forecast, 0))}</b><span>drinks expected</span></div>
      <div class="kpi"><b>${toOrder}</b><span>ingredients to order</span></div>`;
    const items = [...p.items].sort((a, b) => (a.preparation_type === b.preparation_type ? b.prepare - a.prepare : a.preparation_type === "pre_prepared" ? -1 : 1));
    $("#plan-table").innerHTML = `<tr><th>Item</th><th>Type</th><th class="num">Forecast</th><th class="num">Prepare</th></tr>` +
      items.map((i) => `<tr><td>${i.item_name}<br><small style="color:var(--muted)">${i.category}</small></td>
        <td>${i.preparation_type === "pre_prepared" ? '<span class="pill prep">Prepare ahead</span>' : '<span class="pill mto">Made to order</span>'}</td>
        <td class="num">${fmt(i.forecast, 1)}</td>
        <td class="num big">${i.preparation_type === "pre_prepared" ? fmt(i.prepare) : "–"}</td></tr>`).join("");
    $("#ing-table").innerHTML = `<tr><th>Ingredient</th><th class="num">Needed</th><th class="num">In stock</th><th></th></tr>` +
      p.ingredients.map((i) => `<tr><td>${i.ingredient}</td><td class="num">${fmt(i.needed, 1)} ${i.unit}</td>
        <td class="num">${fmt(i.in_stock)}</td><td>${i.status === "ORDER" ? '<span class="pill order">Order</span>' : '<span class="pill ok">OK</span>'}</td></tr>`).join("");
  }

  // ---------- Forecast check ----------
  const accItem = $("#acc-item"), accMethod = $("#acc-method");
  KEYS.forEach((k) => accMethod.add(new Option(METHODS[k], k)));
  accMethod.value = "weekday_avg_4";
  accItem.addEventListener("change", renderAccuracyChart);
  accMethod.addEventListener("change", renderAccuracyChart);

  function renderAccuracy() {
    const s = new Date(D.test_start), e = new Date(D.test_end);
    $("#acc-period").textContent = `Test period ${s.toLocaleDateString("en-GB", { day: "numeric", month: "short" })} – ${e.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })} · ${fmt(D.test_rows)} item-days`;
    const best = Math.min(...D.errors.map((m) => m.mae));
    $("#method-cards").innerHTML = D.errors.map((m) => `
      <div class="method ${m.mae === best ? "best" : ""}">
        <div class="name">${m.method}</div>
        <div class="mae">${fmt(m.mae, 2)} <small>units off / day</small></div>
        <div class="meta">bias ${m.bias > 0 ? "+" : ""}${fmt(m.bias, 2)} · ${fmt(m.mape_pct, 1)}% error</div>
      </div>`).join("");
    const current = accItem.value;
    accItem.innerHTML = "";
    D.items.filter((i) => i.branch_id === branch).forEach((i) => accItem.add(new Option(i.item_name, i.item_id)));
    if ([...accItem.options].some((o) => o.value === current)) accItem.value = current;
    else accItem.value = D.items.find((i) => i.branch_id === branch && i.preparation_type === "pre_prepared").item_id;
    renderAccuracyChart();
  }

  function renderAccuracyChart() {
    const id = Number(accItem.value), k = accMethod.value;
    const series = rows.filter((r) => r.branch_id === branch && r.item_id === id && r.date >= "2026-08-10");
    draw("acc", "#acc-chart", {
      type: "line",
      data: {
        labels: series.map((r) => r.date.slice(5)),
        datasets: [
          { label: "Actual demand", data: series.map((r) => r.demand), borderColor: css("--ink"), backgroundColor: css("--ink"), borderWidth: 2, pointRadius: 0, tension: .25 },
          { label: METHODS[k], data: series.map((r) => r[k]), borderColor: css("--brand"), backgroundColor: css("--brand"), borderWidth: 2.5, borderDash: [6, 4], pointRadius: 0, tension: .25, spanGaps: false },
        ],
      },
      options: baseOptions("Units"),
    });
  }

  // ---------- Buffer simulator ----------
  const simMethod = $("#sim-method"), simBuf = $("#sim-buf"), simScope = $("#sim-scope");
  KEYS.forEach((k) => simMethod.add(new Option(METHODS[k], k)));
  simMethod.value = "weekday_avg_4";
  [simMethod, simBuf, simScope].forEach((el) => el.addEventListener("input", renderSim));

  function simulate(subset, key, buffer) {
    let left = 0, short = 0, prepared = 0, demand = 0;
    for (const r of subset) {
      const prep = key === "current" ? r.produced : Math.ceil(r[key] * (1 + buffer) - 1e-9);
      prepared += prep; demand += r.demand;
      left += Math.max(prep - r.demand, 0); short += Math.max(r.demand - prep, 0);
    }
    return { left, short, prepared, served: demand ? (demand - short) / demand : 0 };
  }

  function renderSim() {
    const subset = testRows.filter((r) => itemInfo[r.item_id].preparation_type === "pre_prepared" && (simScope.value === "all" || r.branch_id === branch));
    const buf = Number(simBuf.value) / 100;
    $("#sim-buf-out").textContent = simBuf.value + "%";
    const cur = simulate(subset, "current", 0), sim = simulate(subset, simMethod.value, buf);
    const delta = (a, b, lowerIsGood) => {
      const d = a - b, pct = b ? (d / b) * 100 : 0;
      const good = lowerIsGood ? d <= 0 : d >= 0;
      return `<span class="${good ? "down-good" : "up-bad"}">${d >= 0 ? "+" : ""}${fmt(pct, 0)}% vs today</span>`;
    };
    $("#sim-result").innerHTML = `
      <div class="stat"><div class="label">Prepared</div><div class="val">${fmt(sim.prepared)}</div><div class="vs">today: ${fmt(cur.prepared)}</div></div>
      <div class="stat"><div class="label">Left over</div><div class="val">${fmt(sim.left)}</div><div class="vs">${delta(sim.left, cur.left, true)}</div></div>
      <div class="stat"><div class="label">Sold out (missed)</div><div class="val">${fmt(sim.short)}</div><div class="vs">${delta(sim.short, cur.short, true)}</div></div>
      <div class="stat"><div class="label">Demand served</div><div class="val">${fmt(sim.served * 100, 1)}%</div><div class="vs">today: ${fmt(cur.served * 100, 1)}%</div></div>`;
    const bufs = Array.from({ length: 26 }, (_, i) => i);
    const curve = bufs.map((b) => simulate(subset, simMethod.value, b / 100));
    draw("sim", "#sim-chart", {
      type: "line",
      data: {
        labels: bufs.map((b) => b + "%"),
        datasets: [
          { label: "Left over", data: curve.map((c) => c.left), borderColor: css("--warn"), backgroundColor: css("--warn"), borderWidth: 2.5, pointRadius: bufs.map((b) => (b === Number(simBuf.value) ? 6 : 0)) },
          { label: "Sold out (missed)", data: curve.map((c) => c.short), borderColor: css("--bad"), backgroundColor: css("--bad"), borderWidth: 2.5, pointRadius: bufs.map((b) => (b === Number(simBuf.value) ? 6 : 0)) },
          { label: "Left over today", data: bufs.map(() => cur.left), borderColor: css("--warn"), borderDash: [4, 4], borderWidth: 1.5, pointRadius: 0 },
          { label: "Missed today", data: bufs.map(() => cur.short), borderColor: css("--bad"), borderDash: [4, 4], borderWidth: 1.5, pointRadius: 0 },
        ],
      },
      options: baseOptions("Units over the test period", "Safety buffer"),
    });
  }

  // ---------- Branch history ----------
  function renderHistory() {
    const br = rows.filter((r) => r.branch_id === branch);
    const cats = {};
    for (const r of br) {
      const c = itemInfo[r.item_id].category;
      cats[c] ??= { produced: 0, sold: 0, leftover: 0, shortage: 0, mto: itemInfo[r.item_id].preparation_type !== "pre_prepared" };
      cats[c].produced += r.produced; cats[c].sold += r.sold; cats[c].leftover += r.leftover; cats[c].shortage += r.shortage;
    }
    const tot = Object.values(cats).reduce((a, c) => ({ produced: a.produced + c.produced, leftover: a.leftover + c.leftover, shortage: a.shortage + c.shortage }), { produced: 0, leftover: 0, shortage: 0 });
    $("#hist-kpis").innerHTML = `
      <div class="kpi"><b>${fmt(tot.produced)}</b><span>units made</span></div>
      <div class="kpi"><b>${fmt(tot.leftover)}</b><span>left over</span></div>
      <div class="kpi"><b>${fmt(tot.shortage)}</b><span>sold out (missed)</span></div>`;
    $("#hist-table").innerHTML = `<tr><th>Category</th><th class="num">Made</th><th class="num">Left over</th><th class="num">Rate</th><th class="num">Missed</th></tr>` +
      Object.entries(cats).sort((a, b) => b[1].leftover - a[1].leftover).map(([c, v]) => `<tr><td>${c}${v.mto ? ' <span class="pill mto">to order</span>' : ""}</td>
        <td class="num">${fmt(v.produced)}</td><td class="num">${fmt(v.leftover)}</td>
        <td class="num">${fmt(v.produced ? (v.leftover / v.produced) * 100 : 0, 1)}%</td><td class="num">${fmt(v.shortage)}</td></tr>`).join("");
    const byDay = {};
    for (const r of br) { byDay[r.date] ??= { l: 0, s: 0 }; byDay[r.date].l += r.leftover; byDay[r.date].s += r.shortage; }
    const days = Object.keys(byDay).sort();
    draw("hist", "#hist-chart", {
      type: "bar",
      data: {
        labels: days.map((d) => d.slice(5)),
        datasets: [
          { label: "Left over", data: days.map((d) => byDay[d].l), backgroundColor: css("--warn"), stack: "a" },
          { label: "Sold out (missed)", data: days.map((d) => -byDay[d].s), backgroundColor: css("--bad"), stack: "a" },
        ],
      },
      options: { ...baseOptions("Units (missed shown below zero)"), scales: { ...baseOptions().scales, x: { ...baseOptions().scales.x, stacked: true }, y: { ...baseOptions("Units").scales.y, stacked: true } } },
    });
  }

  // ---------- Charts ----------
  function baseOptions(yTitle, xTitle) {
    const grid = css("--line"), tick = css("--muted");
    return {
      responsive: true, maintainAspectRatio: false, animation: { duration: 350 },
      interaction: { mode: "index", intersect: false },
      plugins: { legend: { labels: { color: tick, boxWidth: 12, font: { family: "Manrope", weight: 600 } } } },
      scales: {
        x: { grid: { display: false }, ticks: { color: tick, maxRotation: 0, autoSkipPadding: 14 }, title: { display: !!xTitle, text: xTitle, color: tick } },
        y: { grid: { color: grid }, ticks: { color: tick }, title: { display: !!yTitle, text: yTitle, color: tick } },
      },
    };
  }
  function draw(key, canvas, cfg) {
    if (typeof Chart === "undefined") return;
    charts[key]?.destroy();
    charts[key] = new Chart(document.querySelector(canvas), cfg);
  }

  function renderAll() {
    const active = document.querySelector(".tabs button[aria-selected=true]").dataset.tab;
    if (active === "plan") renderPlan();
    if (active === "accuracy") renderAccuracy();
    if (active === "buffer") renderSim();
    if (active === "history") renderHistory();
  }
  let restored = false;
  try {
    const saved = localStorage.getItem("ww-tab");
    const btn = saved && document.querySelector(`.tabs button[data-tab="${saved}"]`);
    if (btn) { btn.click(); restored = true; }
  } catch (e) {}
  if (!restored) renderAll();
})();
