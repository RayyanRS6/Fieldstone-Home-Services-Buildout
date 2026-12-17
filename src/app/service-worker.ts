/** How long after the page has loaded the service worker starts its precache download. */
const AFTER_LOAD_MS = 3000;

/**
 * Registers the PWA's service worker (production builds only). It precaches the
 * app shell and every route, so the technician app opens and moves between
 * screens offline (`navigateFallback` serves the shell for any navigation).
 *
 * It waits until a few seconds after the page has loaded, so the precache never
 * competes with the first screen, and it is skipped on a company's public
 * estimator: a homeowner needs that one page, not the whole app on their phone.
 */
export function registerServiceWorker(): void {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
  if (window.location.pathname.startsWith("/estimate/")) return;
  const register = (): void => {
    window.setTimeout(() => {
      navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {
        /* Offline support is a bonus: the app works the same without it. */
      });
    }, AFTER_LOAD_MS);
  };
  if (document.readyState === "complete") register();
  else window.addEventListener("load", register, { once: true });
}
