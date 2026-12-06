import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const HOP_BY_HOP_REQUEST_HEADERS = new Set([
  "host",
  "connection",
  "keep-alive",
  "proxy-authenticate",
  "proxy-authorization",
  "te",
  "trailer",
  "transfer-encoding",
  "upgrade",
  "content-length",
]);

const HOP_BY_HOP_RESPONSE_HEADERS = new Set([
  "connection",
  "keep-alive",
  "proxy-authenticate",
  "proxy-authorization",
  "te",
  "trailer",
  "transfer-encoding",
  "upgrade",
  "content-encoding",
  "content-length",
]);

function normalizeOrigin(url: string): string {
  return url.trim().replace(/\/+$/, "");
}

function resolveUpstreamCandidates(): string[] {
  const configuredGateway = process.env.API_GATEWAY_INTERNAL_URL
    ? normalizeOrigin(process.env.API_GATEWAY_INTERNAL_URL)
    : "";

  if (process.env.NODE_ENV === "production") {
    return [configuredGateway || "http://127.0.0.1:9080"];
  }

  const configuredBackend = process.env.BACKEND_INTERNAL_URL
    ? normalizeOrigin(process.env.BACKEND_INTERNAL_URL)
    : "http://127.0.0.1:8000";

  const rawCandidates = [
    configuredGateway,
    "http://127.0.0.1:9085",
    "http://127.0.0.1:9080",
    configuredBackend,
  ].filter(Boolean);

  return Array.from(new Set(rawCandidates));
}

function isForeignOrDeadGatewayResponse(
  response: Response,
  bodyBytes: ArrayBuffer
): boolean {
  const isNisGateway = response.headers.get("x-gateway") === "NIS-IAMS-APISIX";

  // If APISIX returned a gateway outage (e.g. host.docker.internal unreachable on Windows),
  // allow dev fallback to direct local Laravel backend.
  if (response.status === 502 || response.status === 503 || response.status === 504) {
    return true;
  }

  if (response.status !== 404) {
    return false;
  }

  // If a foreign server is occupying port 9080 (or APISIX failed to load routes),
  // its 404 will not be a structured NIS-IAMS Laravel error.
  const contentType = response.headers.get("content-type") || "";
  if (!contentType.includes("application/json")) {
    return true;
  }

  try {
    const text = new TextDecoder().decode(bodyBytes);
    const parsed = JSON.parse(text) as Record<string, unknown>;
    if (typeof parsed.error_msg === "string" && parsed.error_msg.includes("404")) {
      return true;
    }
    // Genuine NIS-IAMS Laravel 404s include structured { error: { code, message } }
    if (isNisGateway || (parsed.error && typeof parsed.error === "object")) {
      return false;
    }
    return true;
  } catch {
    return true;
  }
}

async function proxyRequest(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> }
): Promise<NextResponse> {
  const { path } = await context.params;
  const pathSuffix = `/api/v1/${path.join("/")}`;
  const queryString = request.nextUrl.search || "";
  const candidates = resolveUpstreamCandidates();

  const forwardHeaders = new Headers();
  request.headers.forEach((value, key) => {
    if (!HOP_BY_HOP_REQUEST_HEADERS.has(key.toLowerCase())) {
      forwardHeaders.set(key, value);
    }
  });

  if (!forwardHeaders.has("x-forwarded-host")) {
    const reqHost = request.headers.get("host");
    if (reqHost) {
      forwardHeaders.set("x-forwarded-host", reqHost);
    }
  }

  const hasBody = request.method !== "GET" && request.method !== "HEAD";
  const bodyBuffer = hasBody ? await request.arrayBuffer() : undefined;

  let lastError: string | null = null;

  for (let i = 0; i < candidates.length; i += 1) {
    const origin = candidates[i];
    const targetUrl = `${origin}${pathSuffix}${queryString}`;
    const hasMoreCandidates = i < candidates.length - 1;

    try {
      const upstream = await fetch(targetUrl, {
        method: request.method,
        headers: forwardHeaders,
        body: bodyBuffer && bodyBuffer.byteLength > 0 ? bodyBuffer : undefined,
        redirect: "manual",
        cache: "no-store",
      });

      const responseBody =
        request.method === "HEAD" || upstream.status === 204 || upstream.status === 304
          ? null
          : await upstream.arrayBuffer();

      if (
        hasMoreCandidates &&
        responseBody !== null &&
        isForeignOrDeadGatewayResponse(upstream, responseBody)
      ) {
        lastError = `Upstream ${origin} returned HTTP ${upstream.status}`;
        continue;
      }

      const outHeaders = new Headers();
      upstream.headers.forEach((value, key) => {
        const lower = key.toLowerCase();
        if (lower === "set-cookie" || HOP_BY_HOP_RESPONSE_HEADERS.has(lower)) {
          return;
        }
        outHeaders.set(key, value);
      });

      const setCookies =
        typeof upstream.headers.getSetCookie === "function"
          ? upstream.headers.getSetCookie()
          : [];
      for (const cookie of setCookies) {
        outHeaders.append("set-cookie", cookie);
      }

      return new NextResponse(responseBody, {
        status: upstream.status,
        statusText: upstream.statusText,
        headers: outHeaders,
      });
    } catch (err) {
      lastError = err instanceof Error ? err.message : "Connection failed";
      if (!hasMoreCandidates) {
        break;
      }
    }
  }

  return NextResponse.json(
    {
      error: {
        code: "API_GATEWAY_UNREACHABLE",
        message:
          "Unable to reach the NIS-IAMS API backend. Ensure Laravel (php artisan serve --host=0.0.0.0 --port=8000) and Docker services are running.",
        details: process.env.NODE_ENV !== "production" ? lastError : undefined,
      },
    },
    { status: 503 }
  );
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> }
): Promise<NextResponse> {
  return proxyRequest(request, context);
}

export async function HEAD(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> }
): Promise<NextResponse> {
  return proxyRequest(request, context);
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> }
): Promise<NextResponse> {
  return proxyRequest(request, context);
}

export async function PUT(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> }
): Promise<NextResponse> {
  return proxyRequest(request, context);
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> }
): Promise<NextResponse> {
  return proxyRequest(request, context);
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> }
): Promise<NextResponse> {
  return proxyRequest(request, context);
}

export async function OPTIONS(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> }
): Promise<NextResponse> {
  return proxyRequest(request, context);
}
