// Collects posts as the user scrolls, so a long Quotes tab can be gathered by hand.
(function () {
  const state = { focalId: null, focalTime: null, kind: null, items: new Map(), url: location.href };

  function collect() {
    const r = globalThis.LXR.extract(document, location.href);
    if (r.focalId !== state.focalId || r.kind !== state.kind) {
      state.focalId = r.focalId; state.focalTime = r.focalTime; state.kind = r.kind; state.items.clear();
    }
    for (const it of r.items) state.items.set(it.id, it);
    state.url = location.href;
  }

  let pending = null;
  new MutationObserver(() => {
    if (pending) return;
    pending = setTimeout(() => { pending = null; collect(); }, 300);
  }).observe(document.body, { childList: true, subtree: true });
  collect();

  chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
    if (msg && msg.type === "lxr:get") {
      collect();
      reply({ focalId: state.focalId, focalTime: state.focalTime, kind: state.kind, url: state.url, items: [...state.items.values()] });
    } else if (msg && msg.type === "lxr:reset") {
      state.items.clear(); collect();
      reply({ ok: true });
    }
    return true;
  });
})();
