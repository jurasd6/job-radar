export const USER_AGENT = "job-radar/0.1 (personal job alert tool)";

export class HttpError extends Error {
  constructor(
    public readonly status: number,
    public readonly url: string,
  ) {
    super(`HTTP ${status} for ${url}`);
    this.name = "HttpError";
  }
}

export interface RequestOptions {
  retries?: number;
  timeoutMs?: number;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** fetch() with a timeout and exponential-backoff retries on network errors, 429 and 5xx. */
export async function request(
  url: string,
  init: RequestInit = {},
  { retries = 2, timeoutMs = 15_000 }: RequestOptions = {},
): Promise<Response> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, {
        ...init,
        headers: { "User-Agent": USER_AGENT, ...init.headers },
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (res.ok) return res;
      const error = new HttpError(res.status, url);
      if (res.status < 500 && res.status !== 429) throw error; // not worth retrying
      lastError = error;
    } catch (error) {
      if (error instanceof HttpError && error.status < 500 && error.status !== 429) throw error;
      lastError = error;
    }
    if (attempt < retries) await sleep(500 * 2 ** attempt);
  }
  throw lastError;
}

export async function fetchJson<T>(url: string, init?: RequestInit, opts?: RequestOptions): Promise<T> {
  const res = await request(url, init, opts);
  return (await res.json()) as T;
}

export async function fetchText(url: string, init?: RequestInit, opts?: RequestOptions): Promise<string> {
  const res = await request(url, init, opts);
  return res.text();
}
