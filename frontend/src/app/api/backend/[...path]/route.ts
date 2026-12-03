// Same-origin bridge: browser /api/backend/<path> -> FastAPI <BACKEND_URL>/<path>.
// Only the FastAPI routes listed in PRD section 8 are forwarded.

const BACKEND_URL = process.env.BACKEND_URL ?? "http://127.0.0.1:8000";

// Each pattern is a list of path segments. "*" matches one ID segment.
const ALLOWED: Record<"GET" | "POST", string[][]> = {
  GET: [
    ["health"],
    ["batches"],
    ["batches", "*"],
    ["batches", "*", "runs"],
    ["runs", "*"],
    ["overview"],
    ["applications"],
    ["runs", "*", "applications", "tool", "*"],
    ["runs", "*", "applications", "candidate", "*"],
    ["contexts"],
    ["runs", "*", "contexts", "*"],
    ["events"],
    ["assistant", "status"],
    ["assistant", "turns"],
    ["assistant", "turns", "*"],
  ],
  POST: [
    ["batches"],
    ["batches", "*", "runs"],
    ["evidence", "resolve"],
    ["assistant", "turns"],
  ],
};

function isAllowed(method: "GET" | "POST", segments: string[]) {
  if (segments.some((s) => s === "" || s === "." || s === "..")) return false;
  return ALLOWED[method].some(
    (pattern) =>
      pattern.length === segments.length &&
      pattern.every((p, i) => p === "*" || p === segments[i]),
  );
}

function errorResponse(status: number, code: string, message: string) {
  return Response.json({ code, message }, { status });
}

async function forward(
  method: "GET" | "POST",
  request: Request,
  { params }: RouteContext<"/api/backend/[...path]">,
) {
  const { path } = await params;

  if (!isAllowed(method, path)) {
    return errorResponse(404, "not_found", "This API path is not available.");
  }

  const target = new URL(
    "/" + path.map(encodeURIComponent).join("/"),
    BACKEND_URL,
  );
  target.search = new URL(request.url).search;

  // Forward only the headers FastAPI needs. Content-Type carries the
  // multipart boundary for uploads.
  const headers = new Headers();
  for (const name of ["content-type", "accept"]) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }

  let upstream: Response;
  try {
    upstream = await fetch(target, {
      method,
      headers,
      body: method === "POST" ? await request.arrayBuffer() : undefined,
      cache: "no-store",
    });
  } catch {
    return errorResponse(
      502,
      "backend_unavailable",
      "The analysis backend could not be reached.",
    );
  }

  // Pass status and body through unchanged, including FastAPI error bodies.
  const responseHeaders = new Headers({ "cache-control": "no-store" });
  const contentType = upstream.headers.get("content-type");
  if (contentType) responseHeaders.set("content-type", contentType);

  return new Response(upstream.body, {
    status: upstream.status,
    headers: responseHeaders,
  });
}

export function GET(
  request: Request,
  context: RouteContext<"/api/backend/[...path]">,
) {
  return forward("GET", request, context);
}

export function POST(
  request: Request,
  context: RouteContext<"/api/backend/[...path]">,
) {
  return forward("POST", request, context);
}
