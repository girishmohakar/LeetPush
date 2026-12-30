(() => {
  const RE = /\/submissions\/detail\/(\d+)\/(v2\/)?check/;
  const seen = new Set();
  function handle(url, data) {
    const m = String(url).match(RE);
    if (!m || data.state !== 'SUCCESS' || data.status_msg !== 'Accepted' || seen.has(m[1])) return;
    seen.add(m[1]);
    window.postMessage({ source: 'leetpush', id: Number(m[1]) }, location.origin);
  }
  const origFetch = window.fetch;
  window.fetch = async function (...args) {
    const res = await origFetch.apply(this, args);
    if (RE.test(res.url)) res.clone().json().then(d => handle(res.url, d)).catch(() => {});
    return res;
  };
  const open = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (method, url, ...rest) {
    this.addEventListener('load', () => {
      if (RE.test(url)) try { handle(url, JSON.parse(this.responseText)); } catch {}
    });
    return open.call(this, method, url, ...rest);
  };
})();
