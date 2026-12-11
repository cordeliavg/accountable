/**
 * A fetch wrapper that reads the API's error shape: {"error": {"code", "message", "fields"}}.
 *
 * Every request carries the signed-in person's access token (R47) and the browser's time zone,
 * so "today" is the person's own (R56). A 401 renews the session once and tries again; if that
 * fails too, the session has ended and the sign-in screen opens.
 */

export class ApiError extends Error {
  status: number;
  code: string;
  fields: Record<string, string>;

  constructor(status: number, code: string, message: string, fields: Record<string, string> = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

export const NETWORK_MESSAGE = "Can't reach the Accountable server. Check your internet connection and try again.";

/** How the client gets and renews the person's token; SessionProvider connects it. */
export type SessionHooks = {
  token(): string | undefined;
  /** A renewed token, or undefined when the session can't be renewed. Rejects when the sign-in service can't be reached. */
  renew(): Promise<string | undefined>;
  /** The session has ended for good. */
  expire(): void;
};

const SIGNED_OUT: SessionHooks = { token: () => undefined, renew: async () => undefined, expire: () => {} };
let session: SessionHooks = SIGNED_OUT;

let sessionsEnded = 0;

/** Which session is going: it changes each time one ends, so work begun in an earlier one can tell. */
export function sessionNumber(): number {
  return sessionsEnded;
}

/** The session has ended, by signing out or otherwise; SessionProvider calls it. */
export function sessionEnded(): void {
  sessionsEnded += 1;
}

/** Connects the client to the session; returns a function that disconnects it. */
export function connectSession(hooks: SessionHooks): () => void {
  session = hooks;
  return () => {
    if (session === hooks) session = SIGNED_OUT;
  };
}

export function browserTimeZone(): string | undefined {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || undefined;
  } catch {
    return undefined;
  }
}

type Method = "GET" | "POST" | "PATCH" | "PUT" | "DELETE";

export function queryString(params: Record<string, string | number | boolean | undefined | null> = {}): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : "";
}

type ErrorBody = { error?: { code?: string; message?: string; fields?: Record<string, string> } } | null;

function headersFor(token: string | undefined, hasBody: boolean): Record<string, string> {
  const headers: Record<string, string> = {};
  if (hasBody) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = `Bearer ${token}`;
  const zone = browserTimeZone();
  if (zone) headers["X-Time-Zone"] = zone;
  return headers;
}

type Options = { method?: Method; body?: unknown; signal?: AbortSignal };

async function send(path: string, options: Options, token: string | undefined) {
  const hasBody = options.body !== undefined;
  try {
    return await fetch(path, {
      method: options.method ?? "GET",
      headers: headersFor(token, hasBody),
      body: hasBody ? JSON.stringify(options.body) : undefined,
      signal: options.signal,
    });
  } catch (error) {
    // Stopped on purpose, so it isn't the server being out of reach.
    if (options.signal?.aborted) throw error;
    throw new ApiError(0, "network", NETWORK_MESSAGE);
  }
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

function errorFrom(status: number, data: unknown): ApiError {
  const error = (data as ErrorBody)?.error;
  return new ApiError(
    status,
    error?.code ?? "http_error",
    error?.message ?? `The server answered ${status}`,
    error?.fields ?? {},
  );
}

/** A dropped connection while renewing isn't the end of the session, so it's reported as one. */
async function renewOrUnreachable(): Promise<string | undefined> {
  try {
    return await session.renew();
  } catch {
    throw new ApiError(0, "network", NETWORK_MESSAGE);
  }
}

/** Sends the request, and on a 401 renews the session once and sends it again. */
async function sendSignedIn(path: string, options: Options): Promise<Response> {
  const response = await send(path, options, session.token());
  if (response.status !== 401) return response;
  const renewed = await renewOrUnreachable();
  if (!renewed) return response;
  const retried = await send(path, options, renewed);
  if (retried.status === 401) session.expire();
  return retried;
}

export async function api<T>(path: string, options: Options = {}): Promise<T> {
  const response = await sendSignedIn(path, options);
  if (response.status === 204) return undefined as T;
  const data = await readJson(response);
  if (!response.ok) throw errorFrom(response.status, data);
  return data as T;
}

/** A file, such as a quote's PDF or the logo: signed in like `api`, renewing the session once on a 401. */
export async function apiBlob(path: string): Promise<Blob> {
  const response = await sendSignedIn(path, {});
  if (!response.ok) throw errorFrom(response.status, await readJson(response));
  return response.blob();
}

/**
 * Sends a POST whose answer is a stream of JSON lines, and gives each line as it arrives,
 * however the chunks split them (R58). Signed in like `api`, renewing the session once on a 401.
 * Aborting the signal stops it, with the AbortError the browser gives.
 */
export async function* apiStream<T>(path: string, body: unknown, signal?: AbortSignal): AsyncGenerator<T> {
  const response = await sendSignedIn(path, { method: "POST", body, signal });
  if (!response.ok) throw errorFrom(response.status, await readJson(response));
  if (!response.body) return;
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let pending = "";
  for (;;) {
    const { done, value } = await readChunk(reader, signal);
    pending += decoder.decode(value, { stream: !done });
    const lines = pending.split("\n");
    pending = done ? "" : (lines.pop() ?? "");
    for (const line of lines) if (line.trim()) yield JSON.parse(line) as T;
    if (done) return;
  }
}

async function readChunk(reader: ReadableStreamDefaultReader<Uint8Array>, signal?: AbortSignal) {
  try {
    return await reader.read();
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new ApiError(0, "network", NETWORK_MESSAGE);
  }
}

/** Whether an error is a request stopped on purpose. */
export function isAbort(error: unknown): boolean {
  return error instanceof DOMException && error.name === "AbortError";
}

/** The message to show for any error. */
export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error) return error.message;
  return "Something went wrong";
}
