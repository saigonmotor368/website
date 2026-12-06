import { StaffAuthError } from "@/lib/staff-auth-errors";

export const PASSKEY_LOGIN_COOKIE = "sgm_passkey_login_challenge";
export const PASSKEY_REGISTER_COOKIE = "sgm_passkey_register_challenge";

export function passkeyCookieOptions(maxAge = 300) {
  return { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict" as const, path: "/api/auth/passkeys", maxAge };
}

// Keep Supabase sessions server-side. The browser only receives WebAuthn options/metadata.
export async function passkeyRequest<T>(path: string, method: "GET" | "POST" | "DELETE", body?: unknown, token?: string): Promise<T> {
  const baseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
  const apiKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!baseUrl || !apiKey) throw new StaffAuthError("Chưa có cấu hình đăng nhập.", 503, "auth_unavailable");
  let response: Response;
  try {
    response = await fetch(`${baseUrl}/auth/v1${path}`, {
      method, cache: "no-store", signal: AbortSignal.timeout(15000),
      headers: { apikey: apiKey, "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  } catch {
    throw new StaffAuthError("Không thể kết nối máy chủ đăng nhập. Vui lòng thử lại sau.", 503, "auth_unavailable");
  }
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const code = data?.code || data?.error_code;
    if (code === "passkey_disabled") throw new StaffAuthError("Đăng nhập Face ID / vân tay chưa được bật. Anh/chị vẫn có thể dùng mật khẩu.", 503, "passkey_disabled");
    if (response.status === 429) throw new StaffAuthError("Có quá nhiều yêu cầu. Vui lòng đợi một lúc rồi thử lại.", 429, "rate_limited");
    if (response.status >= 500) throw new StaffAuthError("Máy chủ đăng nhập đang không khả dụng. Vui lòng thử lại sau.", 503, "auth_unavailable");
    if (code === "too_many_passkeys") throw new StaffAuthError("Tài khoản đã đủ số passkey cho phép. Hãy xóa passkey không còn sử dụng.", 400, "too_many_passkeys");
    throw new StaffAuthError("Không thể xác nhận passkey. Vui lòng thử lại hoặc đăng nhập bằng mật khẩu.", 400, "passkey_verification_failed");
  }
  if (method !== "DELETE" && data === null) throw new StaffAuthError("Phản hồi đăng nhập không hợp lệ. Vui lòng thử lại.", 503, "auth_unavailable");
  return data as T;
}

export function isSameOrigin(request: Request): boolean {
  return request.headers.get("origin") === new URL(request.url).origin;
}

export function hasVerifiedAuthenticator(credential: unknown): boolean {
  if (!credential || typeof credential !== "object") return false;
  const data = credential as { type?: string; response?: { authenticatorData?: unknown } };
  const encoded = data.response?.authenticatorData;
  if (data.type !== "public-key" || typeof encoded !== "string" || encoded.length > 4096 || !/^[A-Za-z0-9_-]+$/.test(encoded)) return false;
  const bytes = Buffer.from(encoded, "base64url");
  // UP + UV are signed by the authenticator; Supabase verifies the signature next.
  return bytes.length >= 37 && (bytes[32] & 0x05) === 0x05;
}
