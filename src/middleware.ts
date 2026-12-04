import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

/**
 * Clear an invalid admin session.
 */
function clearAuthAndRedirect(request: NextRequest): NextResponse {
  const response = request.nextUrl.pathname.startsWith("/api/")
    ? NextResponse.json({ message: "Admin sign-in required" }, { status: 401 })
    : NextResponse.redirect(new URL("/login", request.url));

  // Clear the auth cookie
  response.cookies.set("auth_token", "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    maxAge: 0,
    path: "/",
  });

  return response;
}

export async function middleware(request: NextRequest) {
  const token = request.cookies.get("auth_token")?.value;
  const { pathname } = request.nextUrl;

  // Allow access to login page and public assets
  if (
    pathname === "/login" ||
    pathname === "/api/auth/login" ||
    pathname === "/icon.png" ||
    pathname.startsWith("/_next") ||
    pathname.startsWith("/image/")
  ) {
    return NextResponse.next();
  }

  if (!token) return clearAuthAndRedirect(request);

  try {
    const session = await fetch(
      `${process.env.BACKEND_API_URL}/auth/admin/validate`,
      {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
        signal: AbortSignal.timeout(5000),
      },
    );
    if (session.ok) return NextResponse.next();
    if (session.status === 401 || session.status === 403)
      return clearAuthAndRedirect(request);
  } catch {
    // Keep the cookie on transient failures so a retry can recover the session.
  }
  return new NextResponse(
    "Admin session verification is unavailable. Please retry.",
    { status: 503 },
  );
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     */
    "/((?!_next/static|_next/image|favicon.ico).*)",
  ],
};
