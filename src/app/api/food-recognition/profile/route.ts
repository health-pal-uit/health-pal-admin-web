import { NextRequest, NextResponse } from "next/server";

const errors: Record<number, string> = {
  401: "Your session has expired. Sign in again.",
  403: "Sign in with an admin account to change the recognition mode.",
  404: "Model switching is unavailable on the running backend.",
  409: "Another switch is in progress. Refresh the current mode in a moment.",
  503: "The AI service could not complete the request. Refresh the current mode before retrying.",
  504: "The request took too long. Refresh the current mode before retrying.",
};

function failure(status: number, message = errors[status]) {
  return NextResponse.json(
    { message: message ?? "Could not contact the recognition service." },
    { status },
  );
}

async function forward(
  request: NextRequest,
  method: "GET" | "PUT",
  body?: string,
) {
  const token = request.cookies.get("auth_token")?.value;
  if (!token) return failure(401);

  const baseUrl = process.env.BACKEND_API_URL;
  if (!baseUrl) return failure(503, "The Admin Web backend URL is missing.");

  try {
    const response = await fetch(
      `${baseUrl.replace(/\/$/, "")}/food-vision/admin/profile`,
      {
        method,
        body,
        cache: "no-store",
        redirect: "error",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        signal: AbortSignal.timeout(method === "GET" ? 8000 : 45000),
      },
    );
    if (!response.ok) return failure(response.status);

    const result = await response.json();
    const active = result.data?.release_profile;
    if (active !== "main10" && active !== "main15-preview") {
      return failure(502, "The backend returned an unknown recognition mode.");
    }
    return NextResponse.json(
      { release_profile: active },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    const timedOut = error instanceof Error && error.name === "TimeoutError";
    return failure(timedOut ? 504 : 502);
  }
}

export async function GET(request: NextRequest) {
  return forward(request, "GET");
}

export async function PUT(request: NextRequest) {
  const host = request.headers.get("host") ?? request.nextUrl.host;
  const protocol =
    request.headers.get("x-forwarded-proto") ??
    request.nextUrl.protocol.slice(0, -1);
  if (request.headers.get("origin") !== `${protocol}://${host}`)
    return failure(403, "Open the Admin Web directly to change the mode.");

  const profile = (await request.json().catch(() => null))?.release_profile;
  if (profile !== "main10" && profile !== "main15-preview")
    return failure(400, "Choose a supported recognition mode.");

  return forward(request, "PUT", JSON.stringify({ release_profile: profile }));
}
