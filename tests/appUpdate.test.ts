import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanUpdateDestination, createUpdateMonitor, updateDestination } from "../src/utils/appUpdate.ts";

const old = "00000000-0000-4000-8000-000000000001";
const next = "00000000-0000-4000-8000-000000000002";
const url = "https://ripasso-8a3bc.web.app/?locale=ko#home";

test("versioned navigation preserves URL state and ignores current/invalid versions", () => {
  assert.equal(updateDestination(url, old, { version: old }), null);
  for (const invalid of [null, {}, { version: 42 }, { version: "https://example.com" }]) {
    assert.equal(updateDestination(url, old, invalid), null);
  }
  const updated = updateDestination(url, old, { version: next })!;
  assert.equal(new URL(updated).searchParams.get("_ripasso_version"), next);
  assert.equal(new URL(updated).searchParams.get("locale"), "ko");
  assert.equal(new URL(updated).hash, "#home");
  assert.equal(updateDestination(updated, old, { version: next }), null);
  assert.equal(cleanUpdateDestination(updated, next), url);
  assert.equal(cleanUpdateDestination(updated, old), null);
});

test("known new release triggers a single navigation", async () => {
  const navigations: string[] = [];
  const monitor = createUpdateMonitor(old, {
    fetchManifest: async () => ({ version: next }),
    currentUrl: () => url,
    navigate: (result) => navigations.push(result),
    isVisible: () => true,
  });
  await Promise.all([monitor.check(), monitor.check()]);
  await monitor.check();
  assert.equal(navigations.length, 1);
  monitor.stop();
});

test("entering a deck cancels and ignores a delayed response", async () => {
  let finish!: (value: unknown) => void;
  let signal: AbortSignal | undefined;
  const monitor = createUpdateMonitor(old, {
    fetchManifest: (s) => {
      signal = s;
      return new Promise(r => { finish = r; });
    },
    currentUrl: () => url,
    navigate: () => assert.fail("Opened a deck; must not navigate"),
    isVisible: () => true,
  });
  const pending = monitor.check();
  monitor.stop();
  assert.ok(signal?.aborted);
  finish({ version: next });
  await pending;
  await monitor.check();
});

test("hidden tabs and failed requests don't reload; recover when visible and online", async () => {
  let visible = false;
  let calls = 0;
  let navigations = 0;
  const monitor = createUpdateMonitor(old, {
    fetchManifest: async () => {
      if (++calls === 1) throw new Error("offline");
      return { version: next };
    },
    currentUrl: () => url,
    navigate: () => { navigations++; },
    isVisible: () => visible,
  });
  await monitor.check();
  assert.equal(calls, 0);
  visible = true;
  await monitor.check();
  assert.equal(navigations, 0);
  await monitor.check();
  assert.equal(navigations, 1);
  monitor.stop();
});
