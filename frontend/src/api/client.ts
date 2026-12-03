/** A fetch wrapper that reads the API's error shape: {"error": {"code", "message", "fields"}}. */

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

const NETWORK_MESSAGE = "Can't reach the Accountable server. Check that npm run dev is still running.";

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

async function send(path: string, options: { method?: Method; body?: unknown }): Promise<Response> {
  const hasBody = options.body !== undefined;
  try {
    return await fetch(path, {
      method: options.method ?? "GET",
      headers: hasBody ? { "Content-Type": "application/json" } : undefined,
      body: hasBody ? JSON.stringify(options.body) : undefined,
    });
  } catch {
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

export async function api<T>(path: string, options: { method?: Method; body?: unknown } = {}): Promise<T> {
  const response = await send(path, options);
  if (response.status === 204) return undefined as T;
  const data = await readJson(response);
  if (!response.ok) throw errorFrom(response.status, data);
  return data as T;
}

/** The message to show for any error. */
export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error) return error.message;
  return "Something went wrong";
}
