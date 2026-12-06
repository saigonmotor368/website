"use client";

import { startAuthentication, startRegistration, type PublicKeyCredentialCreationOptionsJSON, type PublicKeyCredentialRequestOptionsJSON } from "@simplewebauthn/browser";

export function supportsStaffPasskeys() {
  return typeof window !== "undefined" && window.isSecureContext && typeof PublicKeyCredential !== "undefined" && !!navigator.credentials;
}

export async function staffPasskeyAction<T = { ok: boolean }>(body: Record<string, unknown>): Promise<T> {
  const response = await fetch("/api/auth/passkeys", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  const data = await response.json();
  if (!response.ok) throw Object.assign(new Error(data.error || "Không thể xử lý passkey."), { code: data.code });
  return data as T;
}

export async function runStaffPasskey(mode: "login" | "register") {
  if (!supportsStaffPasskeys()) throw new Error("Trình duyệt này chưa hỗ trợ passkey. Vui lòng dùng Safari/Chrome mới hoặc đăng nhập bằng mật khẩu.");
  const options = await staffPasskeyAction<{ challenge_id: string; options: PublicKeyCredentialCreationOptionsJSON | PublicKeyCredentialRequestOptionsJSON }>({ action: `${mode}_options` });
  const credential = mode === "login"
    ? await startAuthentication({ optionsJSON: { ...options.options as PublicKeyCredentialRequestOptionsJSON, userVerification: "required" } })
    : await startRegistration({ optionsJSON: {
      ...options.options as PublicKeyCredentialCreationOptionsJSON,
      authenticatorSelection: {
        ...(options.options as PublicKeyCredentialCreationOptionsJSON).authenticatorSelection,
        residentKey: "required", requireResidentKey: true, userVerification: "required",
      },
    } });
  await staffPasskeyAction({ action: `${mode}_verify`, challengeId: options.challenge_id, credential });
}

export function passkeyErrorMessage(error: unknown) {
  const detail = error as { name?: string; code?: string; message?: string } | null;
  if (detail?.name === "NotAllowedError" || detail?.name === "AbortError" || detail?.code === "ERROR_CEREMONY_ABORTED") {
    return "Chưa hoàn tất xác nhận trên thiết bị. Anh/chị có thể thử lại hoặc dùng mật khẩu.";
  }
  if (detail?.name === "InvalidStateError" || detail?.code === "ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED") return "Passkey này đã được thêm vào tài khoản.";
  if (detail?.name === "SecurityError" || detail?.code === "ERROR_INVALID_RP_ID") return "Vui lòng mở quanly.saigonmotor.vn để dùng passkey của SGM.";
  return error instanceof Error ? error.message : "Không thể sử dụng passkey. Vui lòng thử lại hoặc dùng mật khẩu.";
}
