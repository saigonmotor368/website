"use client";

import Image from "next/image";
import { FormEvent, Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { passkeyErrorMessage, supportsStaffPasskeys, runStaffPasskey } from "@/lib/staff-passkeys-browser";
import styles from "./login.module.css";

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
  const [showPassword, setShowPassword] = useState(false);
  const [activeEmail, setActiveEmail] = useState("");

  useEffect(() => {
    let ignore = false;
    fetch("/api/auth/passkeys", { cache: "no-store" })
      .then(response => response.ok ? response.json() : null)
      .then(data => { if (!ignore) setPasskeyEnabled(data?.enabled === true && supportsStaffPasskeys()); })
      .catch(() => {});
    fetch("/api/auth/me", { cache: "no-store" })
      .then(response => response.ok ? response.json() : null)
      .then(data => { if (!ignore && data?.authenticated && typeof data.user?.email === "string") setActiveEmail(data.user.email); })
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

  const feedback = <>
    {error && <p role="alert" className={styles.error}>{error}</p>}
    {message && <p role="status" className={styles.success}>{message}</p>}
  </>;
  const backToLogin = () => {
    setMode("login"); setError(""); setMessage(""); setRecoveryToken("");
    window.history.replaceState(null, "", "/dang-nhap-noi-bo");
  };

  return (
    <section className={styles.card} aria-labelledby="auth-heading">
      <header className={styles.brand}>
        <span className={styles.logo}><Image src="/logo_sgm_gold.png" alt="Saigon Motor" width={44} height={44} priority /></span>
        <div>
          <p className={styles.eyebrow}>SAIGON MOTOR</p>
          <h1 id="auth-heading">{mode === "login" ? "Đăng nhập quản lý" : mode === "forgot" ? "Quên mật khẩu" : "Đặt mật khẩu mới"}</h1>
        </div>
      </header>
      <p className={styles.intro}>{mode === "login" ? "Hồ sơ, báo giá và công việc trong ngày." : mode === "forgot" ? "Nhập email tài khoản để nhận liên kết khôi phục." : "Tạo mật khẩu mới để đăng nhập lại tài khoản."}</p>
      {mode === "login" && activeEmail && <div className={styles.sessionNotice} role="status"><p>Phiên của <strong>{activeEmail}</strong> vẫn còn hiệu lực.</p><button type="button" onClick={openWorkspace}>Tiếp tục vào quản lý →</button></div>}

      {mode === "login" && <form onSubmit={handleLogin} className={styles.form} noValidate>
        <div className={styles.field}>
          <label htmlFor="sgm-login-email">Email</label>
          <input id="sgm-login-email" name="email" type="email" inputMode="email" autoComplete="username" autoCapitalize="none" spellCheck={false} required placeholder="Email tài khoản SGM" />
        </div>
        <div className={styles.field}>
          <div className={styles.labelRow}>
            <label htmlFor="sgm-login-password">Mật khẩu</label>
            <Link href="/dang-nhap-noi-bo?mode=forgot" onClick={() => { setMode("forgot"); setError(""); setMessage(""); }} className={styles.forgot}>Quên mật khẩu?</Link>
          </div>
          <div className={styles.passwordField}>
            <input id="sgm-login-password" name="password" type={showPassword ? "text" : "password"} required autoComplete="current-password" placeholder="Nhập mật khẩu" />
            <button type="button" className={styles.reveal} aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"} aria-pressed={showPassword} onClick={() => setShowPassword(value => !value)}>{showPassword ? "Ẩn" : "Hiện"}</button>
          </div>
        </div>
        {feedback}
        <button type="submit" disabled={loading} className={styles.primary}>{loading ? "Đang xác thực…" : "Đăng nhập"}<span aria-hidden="true">→</span></button>
        {passkeyEnabled && <>
          <div className={styles.divider}><span>hoặc</span></div>
          <button type="button" disabled={loading} onClick={() => void handlePasskeyLogin()} className={styles.passkey}>
            <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true"><path d="M5 9a7 7 0 0 1 14 0m-11 1a4 4 0 0 1 8 0v4m-4-5v6a9 9 0 0 1-2 6M5 13v2a7 7 0 0 1-1 4m4-6v2a11 11 0 0 1-1 5m12-7v2a7 7 0 0 0 1 4m-5-1a12 12 0 0 0 2 3" /></svg>
            Face ID / Vân tay
          </button>
          <p className={styles.hint}>Dùng passkey đã thêm trên thiết bị. Thiết lập tại mục Bảo mật tài khoản sau khi đăng nhập.</p>
        </>}
      </form>}

      {mode === "forgot" && <form onSubmit={handleForgot} className={styles.form} noValidate>
        <div className={styles.field}><label htmlFor="sgm-recovery-email">Email tài khoản</label><input id="sgm-recovery-email" name="email" type="email" inputMode="email" autoCapitalize="none" spellCheck={false} autoComplete="email" required placeholder="Email tài khoản SGM" /></div>
        {feedback}
        <button type="submit" disabled={loading} className={styles.primary}>{loading ? "Đang gửi…" : "Gửi liên kết khôi phục"}</button>
        <button type="button" disabled={loading} className={styles.secondary} onClick={backToLogin}>← Quay lại đăng nhập</button>
      </form>}

      {mode === "reset" && <form onSubmit={handleReset} className={styles.form} noValidate>
        <div className={styles.field}><label htmlFor="sgm-new-password">Mật khẩu mới</label><input id="sgm-new-password" name="password" type="password" minLength={8} autoComplete="new-password" required placeholder="Tối thiểu 8 ký tự" /></div>
        <div className={styles.field}><label htmlFor="sgm-confirm-password">Xác nhận mật khẩu mới</label><input id="sgm-confirm-password" name="confirmPassword" type="password" minLength={8} autoComplete="new-password" required placeholder="Nhập lại mật khẩu mới" /></div>
        {feedback}
        <button type="submit" disabled={loading} className={styles.primary}>{loading ? "Đang lưu…" : "Cập nhật mật khẩu"}</button>
        <button type="button" disabled={loading} className={styles.secondary} onClick={backToLogin}>← Quay lại đăng nhập</button>
      </form>}
      <footer className={styles.footer}><span>Dành cho nhân sự Saigon Motor</span><Link href="/">Về trang chủ ↗</Link></footer>
    </section>
  );
}

export default function LoginPage() {
  return <main className={styles.page}>
    <Suspense fallback={<section className={styles.card} role="status"><div className={styles.loading}>Đang mở trang đăng nhập…</div></section>}><AuthForm /></Suspense>
  </main>;
}
