// Tiny SVG timeline. Kept separate so it can be tested with a DOM shim.
const NS = "http://www.w3.org/2000/svg";

export function renderChart(svg, result, doc = document) {
  while (svg.firstChild) svg.removeChild(svg.firstChild);
  const W = 360, H = 120, pad = 14, bins = result.histogram;
  if (!bins.length) return svg;
  const max = Math.max(1, ...bins.map((b) => b.count));
  const bw = (W - pad) / bins.length;
  const el = (tag, attrs) => { const e = doc.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); svg.appendChild(e); return e; };

  if (result.burst && result.burst.count >= 8) {
    const x0 = pad + (result.burst.start / 5) * bw, x1 = pad + (result.burst.end / 5) * bw;
    el("rect", { x: x0, y: 0, width: Math.max(2, x1 - x0), height: H - pad, fill: "#38bdf8", opacity: 0.22, "data-role": "burst" });
  }
  bins.forEach((b, i) => {
    const h = ((H - pad - 4) * b.count) / max, ph = ((H - pad - 4) * b.paid) / max, x = pad + i * bw + 1;
    if (b.count) el("rect", { x, y: H - pad - h, width: Math.max(1, bw - 2), height: h, fill: "#38bdf8", rx: 1.5, "data-role": "bar" });
    if (b.paid) el("rect", { x, y: H - pad - ph, width: Math.max(1, bw - 2), height: ph, fill: "#f43f5e", rx: 1.5, "data-role": "paid" });
  });
  for (const m of [0, 60, 120, 180]) {
    if (m / 5 > bins.length) continue;
    const t = el("text", { x: pad + (m / 5) * bw, y: H - 2, fill: "#8b8ba0", "font-size": 9 });
    t.textContent = `${m}m`;
  }
  return svg;
}
