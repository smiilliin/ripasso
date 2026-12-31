// An immutable build identifier is generated alongside version.json by Vite.
// A version-tagged navigation bypasses old HTML caches without touching user data.
const UPDATE_PARAM = "_ripasso_version";
const BUILD_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function updateDestination(currentUrl: string, installed: string, manifest: unknown): string | null {
  const version = (manifest as { version?: unknown } | null)?.version;
  if (typeof version !== "string" || !BUILD_ID.test(version) || version === installed) return null;
  const url = new URL(currentUrl);
  // If a stale response somehow survived the cache-busting navigation, do not loop.
  if (url.searchParams.get(UPDATE_PARAM) === version) return null;
  url.searchParams.set(UPDATE_PARAM, version);
  return url.href;
}

export function cleanUpdateDestination(currentUrl: string, installed: string): string | null {
  const url = new URL(currentUrl);
  if (url.searchParams.get(UPDATE_PARAM) !== installed) return null;
  url.searchParams.delete(UPDATE_PARAM);
  return url.href;
}

interface UpdateEnvironment {
  fetchManifest: (signal: AbortSignal) => Promise<unknown>;
  currentUrl: () => string;
  navigate: (url: string) => void;
  isVisible: () => boolean;
}

// Only mounted at the deck picker. Cancel any in-flight check on session entry.
export function createUpdateMonitor(installed: string, env: UpdateEnvironment) {
  let stopped = false;
  let controller: AbortController | null = null;
  let navigating = false;

  async function check() {
    if (stopped || navigating || controller || !env.isVisible()) return;
    const request = new AbortController();
    controller = request;
    const timeout = setTimeout(() => request.abort(), 8_000);
    try {
      const manifest = await env.fetchManifest(request.signal);
      if (stopped || request.signal.aborted || !env.isVisible()) return;
      const destination = updateDestination(env.currentUrl(), installed, manifest);
      if (destination) {
        navigating = true;
        env.navigate(destination);
      }
    } catch {
      // A failed update check is not a learning-session error.
      navigating = false;
    } finally {
      clearTimeout(timeout);
      controller = null;
    }
  }

  return {
    check,
    stop() {
      stopped = true;
      controller?.abort();
    },
  };
}
