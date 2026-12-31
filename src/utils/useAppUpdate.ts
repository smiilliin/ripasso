import { useLayoutEffect } from "react";
import { cleanUpdateDestination, createUpdateMonitor } from "./appUpdate";

declare const __RIPASSO_BUILD_ID__: string;

export function useAppUpdate(canUpdate: boolean) {
  useLayoutEffect(() => {
    if (!import.meta.env.PROD || !canUpdate) return;
    const installed = __RIPASSO_BUILD_ID__;
    const clean = cleanUpdateDestination(window.location.href, installed);
    if (clean) window.history.replaceState(window.history.state, "", clean);

    const monitor = createUpdateMonitor(installed, {
      async fetchManifest(signal) {
        const response = await fetch("/version.json", { cache: "no-store", signal });
        if (!response.ok) throw new Error("Version unavailable");
        return response.json();
      },
      currentUrl: () => window.location.href,
      navigate: (url) => window.location.replace(url),
      isVisible: () => document.visibilityState === "visible",
    });

    const check = () => { void monitor.check(); };
    check();
    window.addEventListener("pageshow", check);
    document.addEventListener("visibilitychange", check);
    const timer = window.setInterval(check, 60_000);
    return () => {
      monitor.stop();
      window.clearInterval(timer);
      window.removeEventListener("pageshow", check);
      document.removeEventListener("visibilitychange", check);
    };
  }, [canUpdate]);
}
