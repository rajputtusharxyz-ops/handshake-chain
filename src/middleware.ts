import { NextRequest, NextResponse } from "next/server";
import { getAdminSlug } from "@/lib/admin-config";

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (pathname === "/admin" || pathname.startsWith("/admin/")) {
    return new NextResponse("Not Found", {
      status: 404,
      headers: {
        "X-Robots-Tag": "noindex, nofollow",
        "Cache-Control": "no-store",
      },
    });
  }

  const adminSlug = getAdminSlug();
  const isSecretAdmin =
    Boolean(adminSlug) &&
    (pathname === `/${adminSlug}` || pathname.startsWith(`/${adminSlug}/`));
  const isAdminApi = pathname.startsWith("/api/admin");

  if (isSecretAdmin || isAdminApi) {
    const res = NextResponse.next();
    res.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
    res.headers.set("Cache-Control", "no-store");
    return res;
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icons/).*)"],
};
