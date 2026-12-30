// Runs before anything else on the page.
// 1. The policy in index.html allows https: connections, because a user may connect their own endpoint.
//    This narrows it to same-origin, plus that single endpoint origin when the option is on.
//    Browsers enforce every policy on the page together, so this can only tighten the rules.
// 2. Applies the reduced-motion preference and refuses to run inside another site's frame.
// 3. Reloads when the page and its scripts come from different versions, which can happen right after an update.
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

  const KEY = "checkmate.reloads";
  const retry = () => {
    try {
      const count = Number(sessionStorage.getItem(KEY) || 0);
      if (count >= 4) return;
      sessionStorage.setItem(KEY, String(count + 1));
      setTimeout(
        async () => {
          // The browser may have cached a wrong answer for a script, so fetch them all again first.
          const urls = performance.getEntriesByType("resource").map((entry) => entry.name);
          const scripts = urls.filter(
            (url) => url.startsWith(`${location.origin}/assets/`) && url.endsWith(".js"),
          );
          await Promise.allSettled(scripts.map((url) => fetch(url, { cache: "reload" })));
          location.reload();
        },
        500 * 2 ** count,
      );
    } catch {
      // Without storage there is no way to count, and so no safe way to retry.
    }
  };
  addEventListener("error", (event) => event.target instanceof HTMLScriptElement && retry(), true);
  addEventListener("vite:preloadError", retry);
  addEventListener("load", () =>
    setTimeout(() => {
      try {
        sessionStorage.removeItem(KEY);
      } catch {
        // Nothing was counted.
      }
    }, 10_000),
  );
})();
