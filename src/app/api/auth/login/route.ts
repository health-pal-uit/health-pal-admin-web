import { NextResponse } from "next/server";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { email, password, code } = body;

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
      body: JSON.stringify({ email, password, code }),
      cache: "no-store",
    });

    const data = await apiRes.json();

    if (!apiRes.ok || data.statusCode !== 200) {
      return NextResponse.json(
        { message: data.message || "Login failed" },
        { status: apiRes.ok ? 502 : apiRes.status },
      );
    }

    if (data.data?.status === "mfa_required") {
      const response = NextResponse.json({
        status: "mfa_required",
        factors: data.data.factors,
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
      { status: 200 },
    );

    response.cookies.set("auth_token", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: expiresIn,
      path: "/",
    });

    return response;
  } catch (error) {
    console.error("Login Proxy Error:", error);

    return NextResponse.json(
      { message: "Internal server error" },
      { status: 500 },
    );
  }
}
