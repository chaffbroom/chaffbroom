import { BRAND } from './brand.js';

/** The subset of `fetch` the library uses. Tests pass a mock; nothing calls the network directly. */
export type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly url: string,
    readonly method: string,
    readonly body: string,
  ) {
    super(`${method} ${redact(url)} -> HTTP ${status}${body ? `: ${body.slice(0, 300)}` : ''}`);
    this.name = 'HttpError';
  }
}

function redact(url: string): string {
  return url.replace(/(token|key)=[^&]+/gi, '$1=***');
}

export interface RequestOptions {
  method?: string;
  headers?: Record<string, string>;
  body?: unknown;
  /** 'error' refuses a redirect, so a token header never follows one to another host. */
  redirect?: 'follow' | 'error' | 'manual';
}

export async function requestJson<T>(fetchFn: FetchLike, url: string, opts: RequestOptions = {}): Promise<T> {
  const method = opts.method ?? 'GET';
  const headers: Record<string, string> = {
    accept: 'application/json',
    'user-agent': BRAND.userAgent,
    ...opts.headers,
  };
  let body: string | undefined;
  if (opts.body !== undefined) {
    headers['content-type'] = 'application/json';
    body = JSON.stringify(opts.body);
  }
  const res = await fetchFn(url, { method, headers, body, ...(opts.redirect ? { redirect: opts.redirect } : {}) });
  const text = await res.text();
  if (!res.ok) throw new HttpError(res.status, url, method, text);
  if (!text) return undefined as T;
  try {
    return JSON.parse(text) as T;
  } catch {
    return text as unknown as T;
  }
}

export function qs(params: Record<string, string | number | boolean | undefined | null>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== '') sp.set(k, String(v));
  const s = sp.toString();
  return s ? `?${s}` : '';
}
