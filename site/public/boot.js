// Runs before anything else on the page.
// 1. The policy in index.html allows https: connections, because a user may connect their own endpoint.
//    This narrows it to same-origin, plus that single endpoint origin when the option is on.
//    Browsers enforce every policy on the page together, so this can only tighten the rules.
// 2. Applies the reduced-motion preference and refuses to run inside another site's frame.
(() => {
  let extra = "";
  try {
    const byo = JSON.parse(localStorage.getItem("checkmate.byo") || "null");
    if (byo && byo.enabled === true) {
      const url = new URL(byo.url);
      if (url.protocol === "https:") extra = ` ${url.origin}`;
    }
  } catch {
    extra = "";
  }
  const meta = document.createElement("meta");
  meta.httpEquiv = "Content-Security-Policy";
  meta.content = `connect-src 'self'${extra}`;
  document.head.append(meta);

  const root = document.documentElement;
  root.dataset.connect = extra ? "endpoint" : "self";
  const query = matchMedia("(prefers-reduced-motion: reduce)");
  const apply = () => {
    root.dataset.motion = query.matches ? "off" : "on";
  };
  apply();
  query.addEventListener("change", apply);
  if (window.top !== window.self) root.hidden = true;
})();
