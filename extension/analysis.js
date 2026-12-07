// Pure analysis. Runs in the popup and in Node tests.
// Output is a set of measured signals, never a verdict about any company or person.

const MIN = 60_000;

export function shingles(text, n = 3) {
  const w = text.toLowerCase().replace(/https?:\/\/\S+/g, " ").replace(/[@#]\w+/g, " ").replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter(Boolean);
  const out = new Set();
  if (w.length < n) { if (w.length) out.add(w.join(" ")); return out; }
  for (let i = 0; i <= w.length - n; i++) out.add(w.slice(i, i + n).join(" "));
  return out;
}

export function jaccard(a, b) {
  if (!a.size || !b.size) return 0;
  let inter = 0; for (const x of a) if (b.has(x)) inter++;
  return inter / (a.size + b.size - inter);
}

// Groups of 3+ posts whose wording is nearly the same (copy paste talking points).
export function duplicateClusters(items, threshold = 0.5) {
  const sh = items.map((it) => shingles(it.text || ""));
  const parent = items.map((_, i) => i);
  const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  for (let i = 0; i < items.length; i++) {
    if (sh[i].size < 3) continue;
    for (let j = i + 1; j < items.length; j++) if (sh[j].size >= 3 && jaccard(sh[i], sh[j]) >= threshold) parent[find(i)] = find(j);
  }
  const groups = new Map();
  items.forEach((it, i) => { const r = find(i); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(it); });
  return [...groups.values()].filter((g) => g.length >= 3).sort((a, b) => b.length - a.length);
}

export function bestWindow(minutes, width = 30) {
  const s = [...minutes].sort((a, b) => a - b);
  let best = { start: 0, end: width, count: 0 };
  for (let i = 0, j = 0; i < s.length; i++) {
    while (s[j] < s[i] - width) j++; // window ending at s[i]
    const count = i - j + 1;
    if (count > best.count) best = { start: Math.max(0, Math.floor(s[i] - width)), end: Math.ceil(s[i]), count };
  }
  // Tighten to the first and last post inside the window.
  const inside = s.filter((m) => m >= best.start && m <= best.end);
  if (inside.length) { best.start = Math.floor(inside[0]); best.end = Math.ceil(inside[inside.length - 1]); }
  return best;
}

const clamp = (v) => Math.max(0, Math.min(1, v));

export function analyze({ focalTime, items, kind = "quotes", now = Date.now() }) {
  const valid = items.filter((it) => Number.isFinite(it.time));
  const start = focalTime ?? Math.min(...valid.map((i) => i.time));
  const rows = valid.map((it) => ({ ...it, minute: (it.time - start) / MIN })).filter((r) => r.minute >= -1).sort((a, b) => a.minute - b.minute);
  const n = rows.length;
  const result = { kind, n, focalTime: start, paid: 0, signals: [], score: 0, label: "not_enough_data", histogram: [], burst: null, clusters: [] };
  if (!n) return result;

  const minutes = rows.map((r) => r.minute);
  const span = Math.max(60, Math.min(minutes[n - 1], (now - start) / MIN));
  result.spanMinutes = Math.round(span);

  // 5 minute bins over the first 3 hours (or the observed span if shorter).
  const horizon = Math.min(180, Math.ceil(span / 5) * 5);
  for (let b = 0; b < horizon; b += 5) {
    const inBin = rows.filter((r) => r.minute >= b && r.minute < b + 5);
    result.histogram.push({ from: b, to: b + 5, count: inBin.length, paid: inBin.filter((r) => r.paid).length });
  }

  const w = bestWindow(minutes, 30);
  const expected = (n * 30) / span;
  const inBurst = rows.filter((r) => r.minute >= w.start && r.minute <= w.end);
  result.burst = { ...w, expected: Math.round(expected * 10) / 10, ratio: Math.round((w.count / Math.max(1, expected)) * 10) / 10, paid: inBurst.filter((r) => r.paid).length };

  result.paid = rows.filter((r) => r.paid).length;
  const paidShare = result.paid / n;
  const firstHour = rows.filter((r) => r.minute <= 60).length / n;
  result.firstHourShare = Math.round(firstHour * 100) / 100;

  result.clusters = duplicateClusters(rows).map((g) => ({ size: g.length, sample: g[0].text.slice(0, 140), handles: g.map((x) => x.handle) }));
  const dupShare = result.clusters.reduce((s, c) => s + c.size, 0) / n;

  const pts = {
    paid: 40 * clamp(paidShare * 3),
    burst: 25 * clamp((result.burst.ratio - 2) / 4),
    dup: 20 * clamp(dupShare * 2.5),
    early: 15 * clamp((firstHour - 0.5) / 0.4),
  };
  result.score = Math.round(pts.paid + pts.burst + pts.dup + pts.early);
  result.parts = Object.fromEntries(Object.entries(pts).map(([k, v]) => [k, Math.round(v)]));

  const sig = (id, en, he) => result.signals.push({ id, en, he });
  if (result.paid) sig("paid", `${result.paid} of ${n} posts carry a Paid partnership label`, `ל־${result.paid} מתוך ${n} פוסטים יש תווית שיתוף פעולה בתשלום`);
  if (result.burst.ratio >= 2.5 && w.count >= 8) sig("burst", `Burst of ${w.count} posts between minute ${w.start} and ${w.end} (${result.burst.ratio}x the average rate)`, `פרץ של ${w.count} פוסטים בין הדקה ה־${w.start} ל־${w.end} (פי ${result.burst.ratio} מהקצב הממוצע)`);
  if (result.burst.paid >= 3) sig("paid_burst", `${result.burst.paid} of the paid posts landed inside that burst`, `${result.burst.paid} מהפוסטים הממומנים נחתו בתוך הפרץ`);
  if (result.clusters.length) {
    const sizes = result.clusters.slice(0, 4).map((c) => c.size).join(", "), total = result.clusters.reduce((s, c) => s + c.size, 0);
    sig("dup", `${total} posts share near identical wording (groups of ${sizes})`, `${total} פוסטים עם ניסוח כמעט זהה (קבוצות של ${sizes})`);
  }
  if (firstHour >= 0.7 && n >= 20) sig("early", `${Math.round(firstHour * 100)}% of posts arrived in the first hour`, `${Math.round(firstHour * 100)}% מהפוסטים הגיעו בשעה הראשונה`);

  result.label = n < 20 ? "not_enough_data" : result.score >= 60 ? "strong" : result.score >= 30 ? "mixed" : "organic";
  return result;
}

export const LABELS = {
  not_enough_data: { en: "Not enough posts yet. Scroll the Quotes tab to load more.", he: "אין מספיק פוסטים. גללו בלשונית הציטוטים כדי לטעון עוד." },
  organic: { en: "Looks organic. Few signs of coordination.", he: "נראה אורגני. מעט סימנים לתיאום." },
  mixed: { en: "Mixed signals. Some patterns that paid launches often show.", he: "סימנים מעורבים. חלק מהדפוסים שמופיעים בהשקות ממומנות." },
  strong: { en: "Strong coordination signals. Patterns typical of seeded or paid launches.", he: "סימני תיאום חזקים. דפוסים אופייניים להשקה מוזרעת או ממומנת." },
};

export const DISCLAIMER = {
  en: "Signals, not proof. Timing bursts and similar wording also happen naturally (a big account shares it, a community rallies). Paid partnership labels are self declared by posters. Do not accuse anyone based on this alone.",
  he: "סימנים, לא הוכחה. פרצים וניסוח דומה קורים גם באופן טבעי (חשבון גדול משתף, קהילה מתגייסת). תוויות שיתוף פעולה בתשלום מוצהרות על ידי המפרסמים עצמם. אל תאשימו אף אחד רק על סמך זה.",
};

export function toCSV(items) {
  const esc = (s) => `"${String(s ?? "").replace(/"/g, '""')}"`;
  return ["id,handle,time_iso,paid,verified,text", ...items.map((i) => [i.id, i.handle, new Date(i.time).toISOString(), i.paid, i.verified, esc(i.text)].join(","))].join("\n");
}
