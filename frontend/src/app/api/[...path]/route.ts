import { NextRequest, NextResponse } from "next/server";

const BACKEND_URL = process.env.BACKEND_INTERNAL_URL || "http://127.0.0.1:8000";

function applyCorsHeaders(headers: Headers) {
  headers.set("Access-Control-Allow-Origin", "*");
  headers.set("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS");
  headers.set("Access-Control-Allow-Headers", "Content-Type, Authorization, X-FinTrack-Sync-Key");
}

export async function OPTIONS() {
  const headers = new Headers();
  applyCorsHeaders(headers);
  return new NextResponse(null, { status: 204, headers });
}

async function proxyRequest(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> }
) {
  const { path } = await context.params;
  if (
    !path.length ||
    path.some((seg) => !seg || seg === "." || seg === ".." || seg.includes("\\") || seg.includes("\0"))
  ) {
    return NextResponse.json({ detail: "Invalid API path" }, { status: 400 });
  }
  const targetPath = path.join("/");
  const search = request.nextUrl.search;
  const targetUrl = `${BACKEND_URL}/api/${targetPath}${search}`;

  const headers = new Headers();
  const contentType = request.headers.get("content-type");
  if (contentType) {
    headers.set("content-type", contentType);
  }
  const syncKey = request.headers.get("x-fintrack-sync-key");
  if (syncKey) {
    headers.set("x-fintrack-sync-key", syncKey);
  }

  const init: RequestInit = {
    method: request.method,
    headers,
    cache: "no-store",
  };

  if (request.method !== "GET" && request.method !== "HEAD") {
    init.body = await request.arrayBuffer();
  }

  try {
    const res = await fetch(targetUrl, init);
    const body = await res.arrayBuffer();
    const outHeaders = new Headers();
    const resType = res.headers.get("content-type");
    if (resType) outHeaders.set("content-type", resType);
    const resDisposition = res.headers.get("content-disposition");
    if (resDisposition) outHeaders.set("content-disposition", resDisposition);
    applyCorsHeaders(outHeaders);

    return new NextResponse(body, {
      status: res.status,
      headers: outHeaders,
    });
  } catch (err) {
    const errHeaders = new Headers();
    applyCorsHeaders(errHeaders);
    return NextResponse.json(
      { detail: "Backend unreachable", error: String(err) },
      { status: 502, headers: errHeaders }
    );
  }
}

export const GET = proxyRequest;
export const POST = proxyRequest;
export const PUT = proxyRequest;
export const DELETE = proxyRequest;
export const PATCH = proxyRequest;
