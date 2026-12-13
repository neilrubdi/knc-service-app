import app from "@/backend/hono";

/**
 * Catch-all Expo Router API route that forwards requests to our Hono backend.
 *
 * Rork's deploy host mounts the Hono app at `/api`, so external requests to
 * `https://<project>-backend.rork.app/api/stripe/...` arrive at Hono as
 * `/stripe/...`. To keep the local Expo dev path consistent, we strip the
 * leading `/api` here before forwarding so Hono only ever sees its internal
 * paths (e.g. `/stripe/...`, `/trpc/...`, `/health`).
 */
function forward(request: Request): Response | Promise<Response> {
  const url = new URL(request.url);
  url.pathname = url.pathname.replace(/^\/api(\/|$)/, "/");
  const forwarded = new Request(url.toString(), request);
  return app.fetch(forwarded);
}

export function GET(request: Request) {
  return forward(request);
}

export function POST(request: Request) {
  return forward(request);
}

export function PUT(request: Request) {
  return forward(request);
}

export function PATCH(request: Request) {
  return forward(request);
}

export function DELETE(request: Request) {
  return forward(request);
}

export function OPTIONS(request: Request) {
  return forward(request);
}

export function HEAD(request: Request) {
  return forward(request);
}
