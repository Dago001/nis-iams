const API_BASE = process.env.NEXT_PUBLIC_API_URL || "/api/v1";

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly fields?: Record<string, string[]>;

  constructor(status: number, code: string, message: string, fields?: Record<string, string[]>) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

interface RequestOptions extends Omit<RequestInit, "body"> {
  body?: unknown;
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { body, headers, ...rest } = options;
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;

  const response = await fetch(`${API_BASE}${normalizedPath}`, {
    ...rest,
    credentials: "include",
    headers: {
      Accept: "application/json",
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...(headers || {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const text = await response.text();
  let json: Record<string, unknown> | null = null;
  if (text) {
    try {
      json = JSON.parse(text) as Record<string, unknown>;
    } catch {
      json = null;
    }
  }

  if (!response.ok) {
    const errObj = (json?.error as Record<string, unknown> | undefined) || {};
    const fallbackMessage =
      typeof json?.message === "string" && json.message.trim() !== ""
        ? json.message
        : typeof json?.error_msg === "string" && json.error_msg.trim() !== ""
          ? json.error_msg
          : `Request failed (${response.status})`;
    throw new ApiError(
      response.status,
      typeof errObj.code === "string" ? errObj.code : "API_ERROR",
      typeof errObj.message === "string" ? errObj.message : fallbackMessage,
      errObj.fields as Record<string, string[]> | undefined
    );
  }

  return (json ?? {}) as T;
}
