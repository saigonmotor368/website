import { createClient } from "@supabase/supabase-js";
import { NextRequest, NextResponse } from "next/server";
import { ACCESS_COOKIE, REFRESH_COOKIE, getActiveStaffProfile, getCurrentStaff } from "@/lib/staff-auth";
import { StaffAuthError } from "@/lib/staff-auth-errors";
import { hasVerifiedAuthenticator, isSameOrigin, PASSKEY_LOGIN_COOKIE, PASSKEY_REGISTER_COOKIE, passkeyCookieOptions, passkeyRequest } from "@/lib/staff-passkeys";

type OptionsResponse = { challenge_id: string; options: Record<string, unknown> };
type VerifiedSession = { access_token: string; refresh_token: string; expires_in: number; user: { id: string } };

function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });
}
function failure(error: unknown) {
  const detail = error instanceof StaffAuthError ? error : new StaffAuthError("Không thể xử lý passkey. Vui lòng thử lại sau.", 503, "auth_unavailable");
  return json({ error: detail.message, code: detail.code }, detail.status);
}

export async function GET(request: NextRequest) {
  try {
    if (request.nextUrl.searchParams.get("scope") !== "credentials") {
      const settings = await passkeyRequest<{ passkeys_enabled?: boolean; passkey_enabled?: boolean }>("/settings", "GET");
      return json({ enabled: settings.passkeys_enabled === true || settings.passkey_enabled === true });
    }
    const staff = await getCurrentStaff();
    if (!staff) return json({ error: "Vui lòng đăng nhập để quản lý passkey." }, 401);
    const credentials = await passkeyRequest<unknown>("/passkeys", "GET", undefined, request.cookies.get(ACCESS_COOKIE)?.value);
    return json({ credentials });
  } catch (error) { return failure(error); }
}

export async function POST(request: NextRequest) {
  if (!isSameOrigin(request)) return json({ error: "Yêu cầu không hợp lệ." }, 403);
  let body: { action?: string; challengeId?: string; credential?: unknown; passkeyId?: string };
  try {
    const text = await request.text();
    if (text.length > 65536) return json({ error: "Yêu cầu quá lớn." }, 413);
    body = JSON.parse(text);
    if (!body || typeof body !== "object") throw new Error("Invalid request");
  } catch { return json({ error: "Dữ liệu không hợp lệ." }, 400); }
  if (typeof body.action !== "string") return json({ error: "Thao tác không hợp lệ." }, 400);
  const { action } = body;
  const login = action === "login_options" || action === "login_verify";
  const challengeCookie = login ? PASSKEY_LOGIN_COOKIE : PASSKEY_REGISTER_COOKIE;
  try {
    if (action === "login_options") {
      const data = await passkeyRequest<OptionsResponse>("/passkeys/authentication/options", "POST", {});
      if (!data.challenge_id || !data.options) throw new Error("Missing challenge");
      const response = json({ ...data, options: { ...data.options, userVerification: "required" } });
      response.cookies.set(challengeCookie, data.challenge_id, passkeyCookieOptions());
      return response;
    }
    if (action === "login_verify") {
      if (!body.challengeId || body.challengeId !== request.cookies.get(challengeCookie)?.value || !hasVerifiedAuthenticator(body.credential)) {
        throw new StaffAuthError("Phiên xác nhận đã hết hạn hoặc thiết bị chưa được mở khóa. Vui lòng thử lại.", 400, "passkey_verification_failed");
      }
      const session = await passkeyRequest<VerifiedSession>("/passkeys/authentication/verify", "POST", { challenge_id: body.challengeId, credential: body.credential });
      if (!session.access_token || !session.refresh_token || !session.user?.id || !Number.isFinite(session.expires_in)) throw new Error("Invalid session");
      const auth = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
      const { data, error } = await auth.auth.getUser(session.access_token);
      if (error || data.user?.id !== session.user.id) throw new StaffAuthError("Không thể xác minh phiên đăng nhập.", 401, "invalid_session");
      const profile = await getActiveStaffProfile(data.user.id);
      const response = json({ ok: true, staff: { name: profile.full_name, role: profile.role } });
      const options = { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax" as const, path: "/" };
      response.cookies.set(ACCESS_COOKIE, session.access_token, { ...options, maxAge: session.expires_in });
      response.cookies.set(REFRESH_COOKIE, session.refresh_token, { ...options, maxAge: 60 * 60 * 24 * 30 });
      response.cookies.set(challengeCookie, "", passkeyCookieOptions(0));
      return response;
    }
    if (!["register_options", "register_verify", "delete"].includes(action || "")) return json({ error: "Thao tác không hợp lệ." }, 400);
    const staff = await getCurrentStaff();
    if (!staff) return json({ error: "Vui lòng đăng nhập để quản lý passkey." }, 401);
    const token = request.cookies.get(ACCESS_COOKIE)?.value;
    if (action === "delete") {
      if (!body.passkeyId || !/^[0-9a-f-]{36}$/i.test(body.passkeyId)) return json({ error: "Passkey không hợp lệ." }, 400);
      await passkeyRequest(`/passkeys/${body.passkeyId}`, "DELETE", undefined, token);
      return json({ ok: true });
    }
    if (action === "register_options") {
      const signedInAt = Date.parse(staff.user.last_sign_in_at || "");
      if (!Number.isFinite(signedInAt) || Date.now() - signedInAt > 10 * 60 * 1000) throw new StaffAuthError("Vui lòng đăng nhập lại trước khi thêm passkey mới.", 403, "recent_login_required");
      const data = await passkeyRequest<OptionsResponse>("/passkeys/registration/options", "POST", {}, token);
      if (!data.challenge_id || !data.options) throw new Error("Missing challenge");
      const response = json(data);
      response.cookies.set(challengeCookie, `${data.challenge_id}:${staff.user.id}`, passkeyCookieOptions());
      return response;
    }
    if (!body.challengeId || `${body.challengeId}:${staff.user.id}` !== request.cookies.get(challengeCookie)?.value || !body.credential) throw new StaffAuthError("Phiên thêm passkey đã hết hạn. Vui lòng thử lại.", 400, "passkey_verification_failed");
    const credential = await passkeyRequest("/passkeys/registration/verify", "POST", { challenge_id: body.challengeId, credential: body.credential }, token);
    const response = json({ ok: true, credential });
    response.cookies.set(challengeCookie, "", passkeyCookieOptions(0));
    return response;
  } catch (error) {
    const response = failure(error);
    if (action?.endsWith("_verify")) response.cookies.set(challengeCookie, "", passkeyCookieOptions(0));
    return response;
  }
}
