/**
 * The course's API client, kept by name and shape for the books screens in src/finance, and made
 * through this app's own client (api/client.ts). Each request so carries the person's token,
 * renews the session once on a 401 (R46, R47), sends the browser's time zone (R56), and reads
 * this app's error shape. The course's screens tell errors apart by `kind`, worked out here
 * from the status, and call paths without the /api the server's routes start with.
 */
import { ApiError as ClientError, NETWORK_MESSAGE, api as request } from "../../api/client";

export type ApiErrorKind = "fields" | "missing" | "connection" | "server" | "signed-out";

export class ApiError extends Error {
  readonly kind: ApiErrorKind;
  readonly fields: Record<string, string>;

  constructor(kind: ApiErrorKind, message: string, fields: Record<string, string> = {}) {
    super(message);
    this.name = "ApiError";
    this.kind = kind;
    this.fields = fields;
  }
}

/** The message for a server that can't be reached: this app's own (ServerStatus). */
export const CONNECTION_MESSAGE = NETWORK_MESSAGE;

const KINDS: Partial<Record<number, ApiErrorKind>> = {
  0: "connection",
  401: "signed-out",
  404: "missing",
  422: "fields",
};

/** The course's kind of error for an answer's status; this app's client gives 0 for no answer. */
export function kindOf(status: number): ApiErrorKind {
  return KINDS[status] ?? "server";
}

type Options = {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  body?: unknown;
  signal?: AbortSignal;
};

export async function api<T>(path: string, options: Options = {}): Promise<T> {
  try {
    return await request<T>(`/api${path}`, options);
  } catch (error) {
    if (error instanceof ClientError) throw new ApiError(kindOf(error.status), error.message, error.fields);
    throw error;
  }
}
