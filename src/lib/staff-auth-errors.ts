export class StaffAuthError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(message: string, status: number, code: string) {
    super(message);
    this.name = "StaffAuthError";
    this.status = status;
    this.code = code;
  }
}

export function classifyStaffSignInError(error: unknown): StaffAuthError {
  const detail = error && typeof error === "object"
    ? error as { status?: number; code?: string; name?: string; message?: string }
    : {};
  if (detail.status === 429 || detail.code === "over_request_rate_limit") {
    return new StaffAuthError("Có quá nhiều lần đăng nhập. Vui lòng đợi một lúc rồi thử lại.", 429, "rate_limited");
  }
  if ((detail.status !== undefined && detail.status >= 500) || detail.name === "AuthRetryableFetchError") {
    return new StaffAuthError("Hệ thống đăng nhập đang không kết nối được với máy chủ. Vui lòng thử lại sau hoặc liên hệ quản trị viên.", 503, "auth_unavailable");
  }
  if (detail.code === "invalid_credentials" || (detail.name === "AuthApiError" && detail.message === "Invalid login credentials")) {
    return new StaffAuthError("Email hoặc mật khẩu không đúng.", 401, "invalid_credentials");
  }
  if (detail.code === "email_not_confirmed") {
    return new StaffAuthError("Email tài khoản chưa được xác nhận. Vui lòng liên hệ quản trị viên.", 403, "email_not_confirmed");
  }
  if (detail.code === "user_banned") {
    return new StaffAuthError("Tài khoản hiện không được phép đăng nhập. Vui lòng liên hệ quản trị viên.", 403, "account_disabled");
  }
  return new StaffAuthError("Chưa thể xác thực tài khoản với máy chủ. Vui lòng thử lại sau hoặc liên hệ quản trị viên.", 503, "auth_unavailable");
}
