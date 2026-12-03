import { sha256 } from "../util";

export const USER_AGENT = "fishing-data/0.1 (+https://github.com/yyxiong/fishing-data)";

const MIN_INTERVAL_MS = 1500;
let lastRequestAt = 0;

async function throttle(): Promise<void> {
  const wait = lastRequestAt + MIN_INTERVAL_MS - Date.now();
  if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
  lastRequestAt = Date.now();
}

export interface FetchResult {
  url: string;
  status: number;
  fetched_at: string;
  sha256: string;
  content_type: string;
  body: string;
}

export interface FetchOptions {
  retries?: number;
  timeoutMs?: number;
}

export async function fetchText(url: string, options: FetchOptions = {}): Promise<FetchResult> {
  const retries = options.retries ?? 2;
  const timeoutMs = options.timeoutMs ?? 30_000;
  let lastError: unknown;

  for (let attempt = 0; attempt <= retries; attempt += 1) {
    await throttle();
    try {
      const response = await fetch(url, {
        headers: {
          "user-agent": USER_AGENT,
          accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.1",
        },
        redirect: "follow",
        signal: AbortSignal.timeout(timeoutMs),
      });

      if (response.status === 403 || response.status === 401) {
        throw new Error(`HTTP ${response.status} for ${url}; refusing to bypass access control`);
      }
      if (!response.ok) throw new Error(`HTTP ${response.status} for ${url}`);

      const body = await response.text();
      return {
        url: response.url || url,
        status: response.status,
        fetched_at: new Date().toISOString(),
        sha256: sha256(body),
        content_type: response.headers.get("content-type") ?? "",
        body,
      };
    } catch (err) {
      lastError = err;
      if (err instanceof Error && /refusing to bypass/.test(err.message)) throw err;
      if (attempt === retries) break;
      await new Promise((resolve) => setTimeout(resolve, 1000 * (attempt + 1)));
    }
  }

  throw lastError instanceof Error ? lastError : new Error(String(lastError));
}
