// DOM extraction for X post pages. Classic script (content scripts cannot be modules).
// Reads only what X has already rendered for the user. No requests, no scrolling.
(function (root) {
  const EPOCH = 1288834974657n;

  // X post IDs are snowflakes: the creation time is inside the ID.
  function idToTime(id) {
    try { return Number((BigInt(id) >> 22n) + EPOCH); } catch { return null; }
  }

  function postIdFromUrl(url) {
    const m = String(url).match(/\/status(?:es)?\/(\d{5,})/);
    return m ? m[1] : null;
  }

  function pageKind(url) {
    if (/\/status\/\d+\/quotes/.test(url)) return "quotes";
    if (/\/status\/\d+\/retweets/.test(url)) return "reposts";
    if (/\/status\/\d+/.test(url)) return "replies";
    return "other";
  }

  const PAID = [/paid partnership/i, /paid promotion/i, /שיתוף פעולה בתשלום/, /תוכן ממומן/];

  function readArticle(article, focalId) {
    if (article.querySelector('[data-testid="placementTracking"]')) return null; // ads
    // The article's own permalink is the status link that wraps its <time>.
    const own = [...article.querySelectorAll('a[href*="/status/"]')].find((a) => a.querySelector("time"));
    if (!own) return null;
    const id = postIdFromUrl(own.getAttribute("href"));
    if (!id || id === focalId) return null;
    const handleMatch = own.getAttribute("href").match(/^\/?([^/]+)\/status/);
    const handle = handleMatch ? handleMatch[1].replace(/^\//, "") : null;
    const textEl = article.querySelector('[data-testid="tweetText"]');
    const text = textEl ? textEl.textContent.trim() : "";
    const all = article.textContent || "";
    const paid = PAID.some((re) => re.test(all));
    const verified = Boolean(article.querySelector('[data-testid="icon-verified"]'));
    const timeEl = own.querySelector("time");
    const time = idToTime(id) || (timeEl ? Date.parse(timeEl.getAttribute("datetime")) : null);
    return { id, handle, text, paid, verified, time };
  }

  function extract(doc, url) {
    const focalId = postIdFromUrl(url);
    const items = [];
    for (const art of doc.querySelectorAll('article[data-testid="tweet"]')) {
      const it = readArticle(art, focalId);
      if (it) items.push(it);
    }
    return { focalId, focalTime: focalId ? idToTime(focalId) : null, kind: pageKind(url), items };
  }

  const api = { extract, idToTime, postIdFromUrl, pageKind };
  root.LXR = api;
  if (typeof module !== "undefined") module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
