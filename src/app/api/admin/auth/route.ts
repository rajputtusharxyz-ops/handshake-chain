import { NextRequest, NextResponse } from "next/server";
import {
  ADMIN_COOKIE_NAME,
  checkLoginRateLimit,
  clearLoginRateLimit,
  createAdminSessionToken,
  getAdminStartupError,
  getClientIp,
  isAdminConfigured,
  isRequestAdmin,
  recordFailedLogin,
  verifyAdminPasscode,
} from "@/lib/admin-auth";

const NOINDEX_HEADERS = {
  "X-Robots-Tag": "noindex, nofollow, noarchive",
  "Cache-Control": "no-store",
};

export async function GET(request: NextRequest) {
  const startupError = getAdminStartupError();
  if (startupError) {
    return NextResponse.json(
      { authenticated: false, configured: false, error: startupError },
      { status: 503, headers: NOINDEX_HEADERS }
    );
  }

  return NextResponse.json(
    {
      authenticated: isRequestAdmin(request),
      configured: isAdminConfigured(),
      devHint:
        process.env.NODE_ENV !== "production" && !process.env.ADMIN_SECRET
          ? "Development default passcode is active (set ADMIN_SECRET in .env.local)."
          : undefined,
    },
    { headers: NOINDEX_HEADERS }
  );
}

export async function POST(request: NextRequest) {
  try {
    const startupError = getAdminStartupError();
    if (startupError || !isAdminConfigured()) {
      return NextResponse.json(
        { error: startupError || "ADMIN_SECRET is not configured on the server." },
        { status: 503, headers: NOINDEX_HEADERS }
      );
    }

    const clientIp = getClientIp(request);
    const limit = checkLoginRateLimit(clientIp);
    if (!limit.allowed) {
      return NextResponse.json(
        {
          error: `Too many failed login attempts. Try again in ${limit.retryAfterSeconds}s.`,
        },
        {
          status: 429,
          headers: {
            ...NOINDEX_HEADERS,
            "Retry-After": String(limit.retryAfterSeconds),
          },
        }
      );
    }

    const body = (await request.json()) as { passcode?: string };
    const passcode = body.passcode ?? "";
    if (!verifyAdminPasscode(passcode)) {
      recordFailedLogin(clientIp);
      return NextResponse.json(
        { error: "Invalid passcode." },
        { status: 401, headers: NOINDEX_HEADERS }
      );
    }

    clearLoginRateLimit(clientIp);
    const token = createAdminSessionToken();
    const res = NextResponse.json(
      { authenticated: true },
      { headers: NOINDEX_HEADERS }
    );
    res.cookies.set(ADMIN_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });
    return res;
  } catch {
    return NextResponse.json(
      { error: "Invalid request." },
      { status: 400, headers: NOINDEX_HEADERS }
    );
  }
}

export async function DELETE() {
  const res = NextResponse.json(
    { authenticated: false },
    { headers: NOINDEX_HEADERS }
  );
  res.cookies.delete(ADMIN_COOKIE_NAME);
  return res;
}
