import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { ACCESS_COOKIE, REFRESH_COOKIE } from "@/lib/staff-auth";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { PASSKEY_LOGIN_COOKIE, PASSKEY_REGISTER_COOKIE, passkeyCookieOptions } from "@/lib/staff-passkeys";

export async function POST() {
  const token = (await cookies()).get(ACCESS_COOKIE)?.value;
  if (token) {
    try { await getSupabaseAdmin().auth.admin.signOut(token, "local"); }
    catch { /* Always clear this browser's cookies even if Auth is unavailable. */ }
  }
  const response = NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  const options = { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax" as const, path: "/", maxAge: 0 };
  response.cookies.set(ACCESS_COOKIE, "", options);
  response.cookies.set(REFRESH_COOKIE, "", options);
  response.cookies.set(PASSKEY_LOGIN_COOKIE, "", passkeyCookieOptions(0));
  response.cookies.set(PASSKEY_REGISTER_COOKIE, "", passkeyCookieOptions(0));
  return response;
}
