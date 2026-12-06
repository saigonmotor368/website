"use client";

import Image from "next/image";
import { FormEvent, Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { passkeyErrorMessage, supportsStaffPasskeys, runStaffPasskey } from "@/lib/staff-passkeys-browser";

type AuthMode = "login" | "forgot" | "reset";

function AuthForm() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const urlMode = searchParams.get("mode");
  const initialMode: AuthMode =
    urlMode === "reset" || urlMode === "forgot" ? (urlMode as AuthMode) : "login";
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [recoveryToken, setRecoveryToken] = useState("");
  const [passkeyEnabled, setPasskeyEnabled] = useState(false);

  useEffect(() => {
    let ignore = false;
    fetch("/api/auth/passkeys", { cache: "no-store" })
      .then(response => response.ok ? response.json() : null)
      .then(data => { if (!ignore) setPasskeyEnabled(data?.enabled === true && supportsStaffPasskeys()); })
      .catch(() => {});
    return () => { ignore = true; };
  }, []);

  function openWorkspace() {
    const requestedNext = searchParams.get("next");
    // Resolve the URL before checking its origin, including backslash URL variants.
    let next = "/quanly";
    try {
      const target = new URL(requestedNext || "/quanly", window.location.origin);
      if (target.origin === window.location.origin) next = target.pathname + target.search;
    } catch { /* Invalid redirect values fall back to the workspace. */ }
    router.replace(next);
    router.refresh();
  }

  async function handlePasskeyLogin() {
    if (loading) return;
    setLoading(true);
    setError("");
    try {
      await runStaffPasskey("login");
      openWorkspace();
    } catch (error) {
      setError(passkeyErrorMessage(error));
      setLoading(false);
    }
  }

  useEffect(() => {
    // Check for access_token or token in URL hash (Supabase auth redirect)
    if (typeof window !== "undefined") {
      const hash = window.location.hash;
      if (hash && hash.includes("error=")) {
        const params = new URLSearchParams(hash.replace(/^#/, ""));
        const errorCode = params.get("error_code");
        const description = params.get("error_description");
        setTimeout(() => {
          setRecoveryToken("");
          setMode("forgot");
          setError(
            errorCode === "otp_expired"
              ? "Liên kết khôi phục đã hết hạn hoặc đã được sử dụng. Vui lòng yêu cầu một liên kết mới và chỉ mở liên kết trong email mới nhất."
              : description || "Liên kết khôi phục không hợp lệ. Vui lòng yêu cầu một liên kết mới."
          );
          window.history.replaceState(null, "", "/dang-nhap-noi-bo?mode=forgot");
        }, 0);
        return;
      }
      if (hash && hash.includes("access_token=")) {
        const params = new URLSearchParams(hash.replace(/^#/, ""));
        const token = params.get("access_token");
        const type = params.get("type");
        if (token && (type === "recovery" || type === "invite")) {
          // Keep recovery credentials in memory, never in the shareable page URL.
          window.history.replaceState(null, "", "/dang-nhap-noi-bo?mode=reset");
          setTimeout(() => {
            setRecoveryToken(token);
            setMode("reset");
          }, 0);
        }
      }
    }
  }, []);

  async function handleLogin(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setError("");
    setMessage("");

    const form = new FormData(e.currentTarget);
    const email = form.get("email");
    const password = form.get("password");

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || "Không thể đăng nhập.");
      }
      openWorkspace();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Đăng nhập thất bại.");
      setLoading(false);
    }
  }

  async function handleForgot(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setError("");
    setMessage("");

    const form = new FormData(e.currentTarget);
    const email = form.get("email");

    try {
      const response = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || "Không thể gửi yêu cầu đặt lại mật khẩu.");
      }
      setMessage(result.message || "Vui lòng kiểm tra hộp thư email để lấy liên kết khôi phục.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thể xử lý yêu cầu.");
    } finally {
      setLoading(false);
    }
  }

  async function handleReset(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setError("");
    setMessage("");

    const form = new FormData(e.currentTarget);
    const password = String(form.get("password") || "");
    const confirmPassword = String(form.get("confirmPassword") || "");

    if (password.length < 8) {
      setError("Mật khẩu mới phải có tối thiểu 8 ký tự.");
      setLoading(false);
      return;
    }

    if (password !== confirmPassword) {
      setError("Mật khẩu xác nhận không khớp.");
      setLoading(false);
      return;
    }

    try {
      const response = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password, token: recoveryToken || undefined }),
      });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || "Không thể đặt lại mật khẩu.");
      }
      setMessage("Mật khẩu đã được cập nhật thành công! Anh/chị có thể đăng nhập ngay.");
      setTimeout(() => {
        setMode("login");
        setMessage("");
        window.history.replaceState(null, "", "/dang-nhap-noi-bo?next=%2Fquanly");
      }, 2500);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Đặt lại mật khẩu thất bại.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      style={{
        width: 440,
        maxWidth: "calc(100vw - 32px)",
        minWidth: 0,
        background: "#171c27",
        border: "1px solid #303744",
        borderRadius: 24,
        padding: "clamp(22px, 6vw, 36px)",
        color: "white",
        boxShadow: "0 14px 36px rgba(0,0,0,0.22)",
      }}
    >
      <div style={{ textAlign: "center", marginBottom: 26 }}>
        <span
          style={{
            width: 96,
            height: 96,
            display: "inline-grid",
            placeItems: "center",
            overflow: "hidden",
            borderRadius: 24,
            background: "radial-gradient(circle at 50% 35%, rgba(212, 175, 55, 0.22), rgba(15, 20, 30, 0.98) 76%)",
            border: "1px solid rgba(212, 175, 55, 0.38)",
            boxShadow: "0 14px 34px rgba(0, 0, 0, 0.5), 0 0 24px rgba(212, 175, 55, 0.12)",
          }}
        >
          <Image src="/logo_sgm_gold.png" alt="Saigon Motor" width={78} height={78} priority />
        </span>
        <h1 style={{ color: "#d8aa55", marginTop: 14, fontSize: "1.45rem", fontWeight: 800 }}>
          {mode === "login" && "Saigon Motor"}
          {mode === "forgot" && "Quên mật khẩu"}
          {mode === "reset" && "Thiết lập mật khẩu mới"}
        </h1>
        <p style={{ color: "#9aa4b2", marginTop: 6, fontSize: "0.88rem" }}>
          {mode === "login" && "Hệ thống quản lý hồ sơ & dịch vụ nội bộ"}
          {mode === "forgot" && "Nhập email tài khoản để nhận liên kết khôi phục."}
          {mode === "reset" && "Nhập mật khẩu mới cho tài khoản nội bộ."}
        </p>
      </div>

      {mode === "login" && (
        <form onSubmit={handleLogin} noValidate>
          <label style={{ display: "grid", gap: 6, marginBottom: 16, fontSize: "0.88rem" }}>
            Email
            <input
              name="email"
              type="email"
              required
              autoComplete="username"
              placeholder="nhanvien@saigonmotor.vn"
              style={{
                padding: "12px 14px",
                borderRadius: 10,
                border: "1px solid #3d4656",
                background: "#0d1117",
                color: "white",
                width: "100%",
                minWidth: 0,
              }}
            />
          </label>
          <label style={{ display: "grid", gap: 6, marginBottom: 12, fontSize: "0.88rem" }}>
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <span>Mật khẩu</span>
              <Link
                href="/dang-nhap-noi-bo?mode=forgot"
                onClick={() => {
                  setMode("forgot");
                  setError("");
                  setMessage("");
                }}
                style={{
                  background: "rgba(216, 170, 85, 0.1)",
                  border: "1px solid rgba(216, 170, 85, 0.3)",
                  color: "#d8aa55",
                  fontSize: "0.82rem",
                  cursor: "pointer",
                  padding: "10px 12px",
                  minHeight: 44,
                  display: "inline-flex",
                  alignItems: "center",
                  borderRadius: 8,
                }}
              >
                Quên mật khẩu / Đặt lại
              </Link>
            </div>
            <input
              name="password"
              type="password"
              required
              autoComplete="current-password"
              style={{
                padding: "12px 14px",
                borderRadius: 10,
                border: "1px solid #3d4656",
                background: "#0d1117",
                color: "white",
                width: "100%",
                minWidth: 0,
              }}
            />
          </label>

          {error ? (
            <p role="alert" style={{ color: "#ff7b86", fontSize: "0.86rem", marginBottom: 14 }}>
              {error}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={loading}
            style={{
              width: "100%",
              padding: 13,
              border: 0,
              borderRadius: 10,
              background: "#d8aa55",
              color: "#151515",
              fontWeight: 800,
              cursor: loading ? "wait" : "pointer",
              marginTop: 8,
            }}
          >
            {loading ? "Đang xác thực..." : "Đăng nhập"}
          </button>
          {passkeyEnabled && <div style={{ marginTop: 18 }}>
            <div style={{ textAlign: "center", fontSize: "0.8rem", color: "#9aa4b2", marginBottom: 12 }}>hoặc dùng passkey đã thêm</div>
            <button type="button" disabled={loading} onClick={() => void handlePasskeyLogin()} style={{ width: "100%", minHeight: 48, borderRadius: 10, border: "1px solid #7cae91", background: "#eaf4ed", color: "#245b43", fontWeight: 700, padding: "12px 14px", cursor: loading ? "wait" : "pointer" }}>
              Đăng nhập Face ID / vân tay
            </button>
            <p style={{ color: "#9aa4b2", fontSize: "0.78rem", marginTop: 10, lineHeight: 1.6 }}>Thiết bị có thể dùng Face ID, vân tay hoặc mã khóa máy. Thêm passkey sau khi đăng nhập bằng mật khẩu, tại mục Bảo mật tài khoản.</p>
          </div>}
        </form>
      )}

      {mode === "forgot" && (
        <form onSubmit={handleForgot} noValidate>
          <label style={{ display: "grid", gap: 6, marginBottom: 18, fontSize: "0.88rem" }}>
            Email tài khoản
            <input
              name="email"
              type="email"
              required
              autoComplete="email"
              placeholder="nhanvien@saigonmotor.vn"
              style={{
                padding: "12px 14px",
                borderRadius: 10,
                border: "1px solid #3d4656",
                background: "#0d1117",
                color: "white",
                width: "100%",
                minWidth: 0,
              }}
            />
          </label>

          {error ? (
            <p role="alert" style={{ color: "#ff7b86", fontSize: "0.86rem", marginBottom: 14 }}>
              {error}
            </p>
          ) : null}
          {message ? (
            <p role="status" style={{ color: "#69d8c3", fontSize: "0.86rem", marginBottom: 14 }}>
              {message}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={loading}
            style={{
              width: "100%",
              padding: 13,
              border: 0,
              borderRadius: 10,
              background: "#d8aa55",
              color: "#151515",
              fontWeight: 800,
              cursor: loading ? "wait" : "pointer",
            }}
          >
            {loading ? "Đang gửi..." : "Gửi liên kết khôi phục"}
          </button>

          <button
            type="button"
            onClick={() => {
              setMode("login");
              setError("");
              setMessage("");
            }}
            style={{
              width: "100%",
              marginTop: 12,
              padding: 10,
              background: "transparent",
              border: "1px solid #3d4656",
              borderRadius: 10,
              color: "#9aa4b2",
              cursor: "pointer",
              fontSize: "0.86rem",
            }}
          >
            ← Quay lại đăng nhập
          </button>
        </form>
      )}

      {mode === "reset" && (
        <form onSubmit={handleReset} noValidate>
          <label style={{ display: "grid", gap: 6, marginBottom: 14, fontSize: "0.88rem" }}>
            Mật khẩu mới (tối thiểu 8 ký tự)
            <input
              name="password"
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              style={{
                padding: "12px 14px",
                borderRadius: 10,
                border: "1px solid #3d4656",
                background: "#0d1117",
                color: "white",
                width: "100%",
                minWidth: 0,
              }}
            />
          </label>
          <label style={{ display: "grid", gap: 6, marginBottom: 16, fontSize: "0.88rem" }}>
            Xác nhận mật khẩu mới
            <input
              name="confirmPassword"
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              style={{
                padding: "12px 14px",
                borderRadius: 10,
                border: "1px solid #3d4656",
                background: "#0d1117",
                color: "white",
                width: "100%",
                minWidth: 0,
              }}
            />
          </label>

          {error ? (
            <p role="alert" style={{ color: "#ff7b86", fontSize: "0.86rem", marginBottom: 14 }}>
              {error}
            </p>
          ) : null}
          {message ? (
            <p role="status" style={{ color: "#69d8c3", fontSize: "0.86rem", marginBottom: 14 }}>
              {message}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={loading}
            style={{
              width: "100%",
              padding: 13,
              border: 0,
              borderRadius: 10,
              background: "#d8aa55",
              color: "#151515",
              fontWeight: 800,
              cursor: loading ? "wait" : "pointer",
            }}
          >
            {loading ? "Đang lưu..." : "Cập nhật mật khẩu"}
          </button>

          <button
            type="button"
            onClick={() => {
              setMode("login");
              setError("");
              setMessage("");
            }}
            style={{
              width: "100%",
              marginTop: 12,
              padding: 10,
              background: "transparent",
              border: "1px solid #3d4656",
              borderRadius: 10,
              color: "#9aa4b2",
              cursor: "pointer",
              fontSize: "0.86rem",
            }}
          >
            ← Quay lại đăng nhập
          </button>
        </form>
      )}

      <div style={{ textAlign: "center", marginTop: 24, fontSize: "0.78rem", color: "#6c7687" }}>
        <Link href="/" style={{ color: "#9aa4b2", textDecoration: "underline" }}>
          Về trang chủ Saigon Motor
        </Link>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <main
      style={{
        minHeight: "100vh",
        display: "grid",
        placeItems: "center",
        background: "#0d1117",
        padding: "max(16px, env(safe-area-inset-top)) 16px max(16px, env(safe-area-inset-bottom))",
      }}
    >
      <Suspense
        fallback={
          <div
            role="status"
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 14,
              color: "#cbd5e1",
              textAlign: "center",
            }}
          >
            <div
              style={{
                width: 112,
                height: 112,
                display: "grid",
                placeItems: "center",
                overflow: "hidden",
                borderRadius: 28,
                background: "radial-gradient(circle at 50% 35%, rgba(212, 175, 55, 0.22), rgba(15, 20, 30, 0.98) 76%)",
                border: "1px solid rgba(212, 175, 55, 0.38)",
                boxShadow: "0 18px 42px rgba(0, 0, 0, 0.55), 0 0 28px rgba(212, 175, 55, 0.14)",
              }}
            >
              <Image src="/logo_sgm_gold.png" alt="Saigon Motor" width={92} height={92} priority />
            </div>
            <strong style={{ color: "white", letterSpacing: ".08em" }}>SAIGON MOTOR</strong>
            <span style={{ fontSize: ".86rem" }}>Đang tải hệ thống quản lý...</span>
          </div>
        }
      >
        <AuthForm />
      </Suspense>
    </main>
  );
}
