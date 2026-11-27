import type { FetchLike } from '../../src/http.js';

export interface Call {
  method: string;
  url: string;
  headers: Record<string, string>;
  body?: any;
}

type Responder = (call: Call) => { status?: number; body?: unknown } | unknown;

interface Route {
  method: string;
  match: RegExp;
  respond: Responder;
}

/**
 * A fetch stand-in that only answers registered routes. Any unregistered request throws,
 * so a test can never reach a real API.
 */
export function mockFetch() {
  const routes: Route[] = [];
  const calls: Call[] = [];
  const fetchFn: FetchLike = async (url, init = {}) => {
    const method = (init.method ?? 'GET').toUpperCase();
    const headers = Object.fromEntries(Object.entries((init.headers ?? {}) as Record<string, string>).map(([k, v]) => [k.toLowerCase(), v]));
    const call: Call = { method, url, headers, body: init.body ? JSON.parse(String(init.body)) : undefined };
    calls.push(call);
    const route = routes.find((r) => r.method === method && r.match.test(url));
    if (!route) throw new Error(`mockFetch: unexpected ${method} ${url}`);
    const out = route.respond(call) as any;
    const wrapped = out && typeof out === 'object' && ('status' in out || 'body' in out) && Object.keys(out).every((k) => k === 'status' || k === 'body');
    const status = wrapped ? (out.status ?? 200) : 200;
    const body = wrapped ? out.body : out;
    return new Response(body === undefined ? '' : JSON.stringify(body), {
      status,
      headers: { 'content-type': 'application/json' },
    });
  };
  const api = {
    fetch: fetchFn,
    calls,
    on(method: string, match: RegExp | string, respond: Responder | object | unknown[]) {
      const re = typeof match === 'string' ? new RegExp(`^${match.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`) : match;
      routes.push({ method, match: re, respond: typeof respond === 'function' ? (respond as Responder) : () => respond });
      return api;
    },
    deletes() {
      return calls.filter((c) => c.method === 'DELETE' || (c.method === 'POST' && JSON.stringify(c.body ?? '').includes('Delete')));
    },
  };
  return api;
}

export const NOW = new Date('2026-10-27T12:00:00Z');
export const daysAgo = (d: number) => new Date(NOW.getTime() - d * 86_400_000).toISOString();
export const hoursAgo = (h: number) => new Date(NOW.getTime() - h * 3_600_000).toISOString();
