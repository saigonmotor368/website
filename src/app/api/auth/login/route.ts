import { NextRequest, NextResponse } from "next/server";
import { ACCESS_COOKIE, REFRESH_COOKIE, signInStaff } from "@/lib/staff-auth";
import { StaffAuthError } from "@/lib/staff-auth-errors";

export async function POST(request: NextRequest) {
  let body: { email?: unknown; password?: unknown };
  try {
    body = await request.json();
    if (!body || typeof body !== "object") throw new Error("Invalid body");
  } catch {
    return NextResponse.json({ error: "Dữ liệu không hợp lệ." }, { status: 400 });
  }
  if (typeof body.email !== "string" || typeof body.password !== "string" || !body.email.trim() || !body.password) {
    return NextResponse.json({ error: "Vui lòng nhập email và mật khẩu." }, { status: 400 });
  }
  try {
    const { session, profile } = await signInStaff(body.email.trim().toLowerCase(), body.password);
    const response = NextResponse.json({ ok: true, staff: { name: profile.full_name, role: profile.role } });
    const secure = process.env.NODE_ENV === "production";
    response.cookies.set(ACCESS_COOKIE, session.access_token, { httpOnly: true, secure, sameSite: "lax", path: "/", maxAge: session.expires_in });
    response.cookies.set(REFRESH_COOKIE, session.refresh_token, { httpOnly: true, secure, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 30 });
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    const failure = error instanceof StaffAuthError ? error : new StaffAuthError(
      "Hệ thống đăng nhập đang không khả dụng. Vui lòng thử lại sau hoặc liên hệ quản trị viên.", 503, "auth_unavailable"
    );
    return NextResponse.json({ error: failure.message, code: failure.code }, { status: failure.status, headers: { "Cache-Control": "no-store" } });
  }
}
