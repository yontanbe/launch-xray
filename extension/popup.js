import { analyze, LABELS, DISCLAIMER, toCSV } from "./analysis.js";
import { renderChart } from "./chart.js";

const UI = {
  en: { open: "Open a launch post on x.com, click its Quotes tab, scroll down to load the quotes, then open Launch X-Ray again.", notx: "Open a post on x.com first.",
    refresh: "Refresh", reset: "Start over", meta: (r) => `${r.n} ${r.kind} collected over ${r.spanMinutes} min. Scroll for more.`, legend: "5 minute bins from the moment the post went live. Red = Paid partnership. Shaded = biggest 30 minute burst." },
  he: { open: "פתחו פוסט השקה ב־x.com, לחצו על לשונית הציטוטים, גללו כדי לטעון אותם, ואז פתחו שוב את Launch X-Ray.", notx: "קודם פתחו פוסט ב־x.com.",
    refresh: "רענון", reset: "להתחיל מחדש", meta: (r) => `נאספו ${r.n} פוסטים לאורך ${r.spanMinutes} דקות. גללו כדי לאסוף עוד.`, legend: "עמודות של 5 דקות מרגע הפרסום. אדום = שיתוף פעולה בתשלום. אזור מוצלל = הפרץ הגדול ביותר של 30 דקות." },
};

let lang = (navigator.language || "en").startsWith("he") ? "he" : "en";
let data = null, result = null;
const $ = (id) => document.getElementById(id);

async function activeTab() {
  // ?tabId= lets the popup be opened as a page (used by the end to end test).
  const forced = new URLSearchParams(location.search).get("tabId");
  if (forced) return chrome.tabs.get(Number(forced));
  const [t] = await chrome.tabs.query({ active: true, currentWindow: true });
  return t;
}

async function load() {
  const tab = await activeTab();
  // The tab URL is hidden (no "tabs" permission on purpose). The content script only
  // exists on x.com, so if it answers we are on X.
  if (!tab) return showEmpty(UI[lang].notx);
  try { data = await chrome.tabs.sendMessage(tab.id, { type: "lxr:get" }); }
  catch { return showEmpty(UI[lang].notx); }
  if (!data || !data.focalId || !data.items.length) return showEmpty(UI[lang].open);
  result = analyze({ focalTime: data.focalTime, items: data.items, kind: data.kind });
  render();
}

function showEmpty(msg) { $("res").hidden = true; $("empty").hidden = false; $("empty").textContent = msg; }

function render() {
  if (!result) return load();
  const L = UI[lang];
  document.documentElement.dir = lang === "he" ? "rtl" : "ltr";
  $("lang").textContent = lang === "he" ? "English" : "עברית";
  $("empty").hidden = true; $("res").hidden = false;
  $("num").textContent = result.label === "not_enough_data" ? "?" : result.score;
  $("num").style.color = { strong: "var(--paid)", mixed: "var(--warn)", organic: "var(--ok)" }[result.label] || "var(--mut)";
  $("label").textContent = LABELS[result.label][lang];
  $("meta").textContent = L.meta(result);
  $("legend").textContent = L.legend;
  $("signals").innerHTML = "";
  for (const s of result.signals) { const li = document.createElement("li"); li.textContent = s[lang]; $("signals").appendChild(li); }
  $("disclaimer").textContent = DISCLAIMER[lang];
  $("refresh").textContent = L.refresh; $("reset").textContent = L.reset;
  renderChart($("chart"), result);
}

function download(name, text, type) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click();
}

$("lang").onclick = () => { lang = lang === "he" ? "en" : "he"; render(); };
$("refresh").onclick = load;
$("reset").onclick = async () => { const t = await activeTab(); await chrome.tabs.sendMessage(t.id, { type: "lxr:reset" }); load(); };
$("csv").onclick = () => download(`launch-xray-${data.focalId}.csv`, toCSV(data.items), "text/csv");
$("json").onclick = () => download(`launch-xray-${data.focalId}.json`, JSON.stringify({ ...result, items: data.items }, null, 2), "application/json");
load();
