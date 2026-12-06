import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

function expired(token: string) {
  try {
    const payload = JSON.parse(
      atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))
    );
    return !payload.exp || payload.exp * 1000 < Date.now() + 60_000;
  } catch {
    return true;
  }
}

function loginRedirect(request: NextRequest) {
  const url = new URL("/dang-nhap-noi-bo", request.url);
  url.searchParams.set("next", request.nextUrl.pathname + request.nextUrl.search);
  const response = NextResponse.redirect(url);
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

function authenticatedResponse(request: NextRequest) {
  const headers = new Headers(request.headers);
  headers.set("x-sgm-return-to", request.nextUrl.pathname + request.nextUrl.search);
  headers.set("cookie", request.cookies.toString());
  const response = NextResponse.next({ request: { headers } });
  response.headers.set("X-Robots-Tag", "noindex, nofollow");
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export async function proxy(request: NextRequest) {
  const host = request.headers.get("host") || "";
  const isSubdomain = host.startsWith("quanly.") || host.includes("quanly-");
  const pathname = request.nextUrl.pathname;

  // Convenience redirect from /quan-ly to /quanly
  if (pathname.startsWith("/quan-ly")) {
    const target = pathname.replace(/^\/quan-ly/, "/quanly");
    return NextResponse.redirect(new URL(target, request.url));
  }

  // If host is marketing domain and accessing /quanly in production, redirect to subdomain
  if (
    process.env.NODE_ENV === "production" &&
    !isSubdomain &&
    host.includes("saigonmotor.vn") &&
    pathname.startsWith("/quanly")
  ) {
    const subUrl = new URL(pathname, "https://quanly.saigonmotor.vn");
    return NextResponse.redirect(subUrl, { status: 307 });
  }

  // If on subdomain and root path, rewrite to /quanly dashboard
  if (isSubdomain && pathname === "/") {
    const dashboardUrl = new URL("/quanly", request.url);
    return NextResponse.redirect(dashboardUrl);
  }

  // If not accessing internal protected routes on standard domain, pass through
  const isProtectedRoute =
    pathname.startsWith("/quanly") ||
    isSubdomain;

  if (!isProtectedRoute) {
    return NextResponse.next();
  }

  const access = request.cookies.get("sgm_staff_access")?.value;
  const refresh = request.cookies.get("sgm_staff_refresh")?.value;
  if (!access && !refresh) return loginRedirect(request);

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return loginRedirect(request);
  // A decoded expiry is only a refresh hint. Always verify the JWT signature.
  const auth = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const isVerified = async (token: string) => {
    const { data, error } = await auth.auth.getClaims(token);
    return !error && !!data?.claims.sub && data.claims.iss === `${url.replace(/\/$/, "")}/auth/v1` && data.claims.role === "authenticated";
  };
  try {
    if (access && !expired(access) && await isVerified(access)) return authenticatedResponse(request);
    if (!refresh) return loginRedirect(request);
    const { data, error } = await auth.auth.refreshSession({ refresh_token: refresh });
    const session = data.session;
    if (error || !session || !await isVerified(session.access_token)) return loginRedirect(request);

    // The current server render must receive the refreshed cookies as well.
    request.cookies.set("sgm_staff_access", session.access_token);
    request.cookies.set("sgm_staff_refresh", session.refresh_token);
    const response = authenticatedResponse(request);
    const options = { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax" as const, path: "/" };
    response.cookies.set("sgm_staff_access", session.access_token, { ...options, maxAge: session.expires_in });
    response.cookies.set("sgm_staff_refresh", session.refresh_token, { ...options, maxAge: 60 * 60 * 24 * 30 });
    return response;
  } catch { return loginRedirect(request); }

}

export const config = {
  matcher: [
    "/",
    "/quanly/:path*",
    "/quan-ly/:path*",
  ],
};
