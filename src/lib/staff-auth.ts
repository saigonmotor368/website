import { cookies } from "next/headers";
import { createClient } from "@supabase/supabase-js";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { classifyStaffSignInError, StaffAuthError } from "@/lib/staff-auth-errors";

export const ACCESS_COOKIE = "sgm_staff_access";
export const REFRESH_COOKIE = "sgm_staff_refresh";

function publicConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error("Supabase public credentials are not configured");
  return { url, key };
}

export async function signInStaff(email: string, password: string) {
  const { url, key } = publicConfig();
  const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error) throw classifyStaffSignInError(error);
  if (!data.session || !data.user) throw classifyStaffSignInError(null);
  const profile = await getActiveStaffProfile(data.user.id);
  return { session: data.session, profile };
}

export async function getActiveStaffProfile(userId: string) {
  const admin = getSupabaseAdmin();
  const { data: profile, error: profileError } = await admin
    .from("staff_profiles")
    .select("user_id,role,full_name,is_active")
    .eq("user_id", userId)
    .eq("is_active", true)
    .maybeSingle();

  if (profileError) throw new StaffAuthError("Không thể kiểm tra quyền truy cập nhân sự. Vui lòng thử lại sau.", 503, "profile_unavailable");

  if (profile) {
    return profile;
  }
  throw new StaffAuthError("Tài khoản chưa được cấp quyền truy cập hệ thống nội bộ.", 403, "staff_access_denied");
}

export async function getCurrentStaff() {
  const jar = await cookies();
  const token = jar.get(ACCESS_COOKIE)?.value;
  if (!token) return null;
  try {
    const { url, key } = publicConfig();
    const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data, error } = await client.auth.getUser(token);
    if (error || !data.user) return null;
    const admin = getSupabaseAdmin();
    const { data: profile } = await admin
      .from("staff_profiles")
      .select("user_id,role,full_name,is_active")
      .eq("user_id", data.user.id)
      .eq("is_active", true)
      .maybeSingle();
    if (profile) return { user: data.user, profile };
    return null;
  } catch {
    return null;
  }
}

export async function requestPasswordReset(email: string) {
  const { url, key } = publicConfig();
  const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const siteUrl = process.env.STAFF_AUTH_ORIGIN || "https://quanly.saigonmotor.vn";
  const { error } = await client.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
    redirectTo: `${siteUrl}/dang-nhap-noi-bo?mode=reset`,
  });
  if (error) throw new Error(error.message || "Không thể gửi email đặt lại mật khẩu.");
  return true;
}

export async function updateStaffPassword(password: string, customToken?: string) {
  const { url, key } = publicConfig();
  let token = customToken;
  if (!token) {
    const jar = await cookies();
    token = jar.get(ACCESS_COOKIE)?.value;
  }
  if (!token) throw new Error("Phiên làm việc đã hết hạn hoặc mã khôi phục không hợp lệ.");
  const response = await fetch(`${url}/auth/v1/user`, {
    method: "PUT",
    headers: {
      apikey: key,
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ password }),
  });
  const result = (await response.json().catch(() => null)) as
    | { message?: string; error_description?: string }
    | null;
  if (!response.ok) {
    throw new Error(
      result?.message || result?.error_description || "Không thể cập nhật mật khẩu."
    );
  }
  return result;
}
