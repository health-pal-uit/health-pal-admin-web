import { NextResponse } from "next/server";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { email, password, code, setup } = body;

    const baseUrl = process.env.BACKEND_API_URL;

    if (!baseUrl) {
      return NextResponse.json(
        {
          message: "Server configuration error: Missing BACKEND_API_URL",
        },
        { status: 500 },
      );
    }

    const apiRes = await fetch(`${baseUrl}/auth/admin/login`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ email, password, code, setup }),
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });

    if (apiRes.status === 404) {
      return NextResponse.json(
        {
          message:
            "The running backend does not have Admin MFA enabled. Update and restart the backend.",
        },
        { status: 503 },
      );
    }

    const data = await apiRes.json();

    if (!apiRes.ok || data.statusCode !== 200) {
      return NextResponse.json(
        { message: data.message || "Login failed" },
        { status: apiRes.ok ? 502 : apiRes.status },
      );
    }

    const next = data.data;
    if (
      next?.status === "mfa_required" ||
      next?.status === "setup_required" ||
      next?.status === "setup_verification_required"
    ) {
      const results = {
        status: next.status,
        ...(next.status === "mfa_required" ? { factors: next.factors } : {}),
        ...(next.status === "setup_verification_required"
          ? {
              factorId: next.factorId,
              qrCode: next.qrCode,
              secret: next.secret,
            }
          : {}),
      };
      const response = NextResponse.json(results, {
        headers: { "Cache-Control": "no-store" },
      });
      response.cookies.delete("auth_token");
      return response;
    }

    const { token, expiresIn, status } = data.data ?? {};
    if (
      status !== "authenticated" ||
      !code ||
      typeof token !== "string" ||
      !token ||
      !Number.isInteger(expiresIn) ||
      expiresIn <= 0
    ) {
      return NextResponse.json(
        { message: "Token not found in response" },
        { status: 500 },
      );
    }

    const response = NextResponse.json(
      { status: "authenticated", message: "Login successful" },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );

    response.cookies.set("auth_token", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: expiresIn,
      path: "/",
    });

    return response;
  } catch {
    return NextResponse.json(
      {
        message: "Admin sign-in is temporarily unavailable. Please try again.",
      },
      { status: 503 },
    );
  }
}
