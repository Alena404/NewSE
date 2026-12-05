import { useEffect } from "react";

// Development previews run through the dev server, whose assets change on every edit. A cached
// shell there would serve stale code, so the worker is registered only in production builds.
export function ServiceWorkerRegistration() {
  useEffect(() => {
    if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js").catch((error: unknown) => {
      console.error("Offline support could not be enabled:", error);
    });
  }, []);

  return null;
}
