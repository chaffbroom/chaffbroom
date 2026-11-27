// No test may reach the network. The CLI and the Action fall back to the global fetch, so replace it
// with one that throws; tests that need an API stub it (vi.stubGlobal) or inject a mockFetch.
// (Pattern copied from mainfast/*/test/setup.ts.)
import { beforeEach, vi } from 'vitest';

export const networkGuard = async (url: unknown): Promise<never> => {
  throw new Error(`test tried to reach the network: ${String(url)} (inject test/helpers/mockFetch)`);
};

globalThis.fetch = networkGuard as unknown as typeof fetch;
beforeEach(() => {
  // vi.unstubAllGlobals() in a previous test restores this guard, not the real fetch
  if (globalThis.fetch !== (networkGuard as unknown)) vi.unstubAllGlobals();
});
