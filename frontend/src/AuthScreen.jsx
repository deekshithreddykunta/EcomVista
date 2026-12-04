import React, { useEffect, useState } from "react";
import { Eye, EyeOff, ArrowLeft, Mail, ShieldCheck, LockKeyhole } from "lucide-react";
import { useAuth } from "./context/useAuth.js";
import { authApi, getApiErrorMessage } from "./services/api";
import "./AuthScreen.css";

export default function AuthScreen({
  recoveryOnly = false,
  initialEmail = "",
  onRecoveryComplete,
  onCancelRecovery,
}) {
  const { login, register } = useAuth();

  const [mode, setMode] = useState(recoveryOnly ? "forgot" : "login");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [otp, setOtp] = useState("");
  const [resetToken, setResetToken] = useState("");
  const [resendSeconds, setResendSeconds] = useState(0);

  const [form, setForm] = useState({
    name: "",
    email: initialEmail,
    password: "",
    businessName: "",
    category: "Other",
    currency: "INR",
  });

  const update = (event) => {
    setForm((current) => ({
      ...current,
      [event.target.name]: event.target.value,
    }));
  };

  const changeMode = (nextMode) => {
    setError("");
    setNotice("");
    setShowPassword(false);
    setMode(nextMode);
  };

  useEffect(() => {
    if (mode !== "verify" || resendSeconds <= 0) return undefined;

    const timer = window.setTimeout(() => {
      setResendSeconds((seconds) => Math.max(0, seconds - 1));
    }, 1000);

    return () => window.clearTimeout(timer);
  }, [mode, resendSeconds]);

  const requestOtp = async () => {
    setError("");
    setNotice("");
    setBusy(true);

    try {
      const response = await authApi.requestPasswordReset({
        email: form.email.trim(),
      });

      setOtp("");
      setResetToken("");
      setResendSeconds(60);
      setMode("verify");
      setNotice(
        response.data.message ||
        "If an account exists for that email, a reset code will be sent shortly."
      );
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const resendOtp = async () => {
    if (resendSeconds > 0 || busy) return;

    await requestOtp();
  };

  const submit = async (event) => {
    event.preventDefault();
    setError("");
    setNotice("");
    setBusy(true);

    try {
      if (mode === "login") {
        await login(form.email.trim(), form.password);
        return;
      }

      if (mode === "register") {
        await register({
          ...form,
          name: form.name.trim(),
          email: form.email.trim(),
          businessName: form.businessName.trim(),
        });
        return;
      }

      if (mode === "forgot") {
        setBusy(false);
        await requestOtp();
        return;
      }

      if (mode === "verify") {
        const response = await authApi.verifyPasswordResetOtp({
          email: form.email.trim(),
          otp,
        });

        if (!response.data?.resetToken) {
          throw new Error("The server did not return a valid reset session.");
        }

        setResetToken(response.data.resetToken);
        setOtp("");
        setMode("reset");
        setNotice("Your email has been verified. Set a new password.");
        return;
      }

      if (mode === "reset") {
        await authApi.resetPassword({
          resetToken,
          password: form.password,
        });

        setForm((current) => ({
          ...current,
          password: "",
        }));

        setOtp("");
        setResetToken("");
        if (recoveryOnly) {
  onRecoveryComplete?.();
  return;
}

setMode("login");
setNotice("Password reset successfully. Please sign in with your new password.");

      }
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const isLogin = mode === "login";
  const isRegister = mode === "register";
  const isForgot = mode === "forgot";
  const isVerify = mode === "verify";
  const isReset = mode === "reset";

  const heading = {
    login: "Welcome back",
    register: "Create your account",
    forgot: "Forgot your password?",
    verify: "Verify your email",
    reset: "Create a new password",
  }[mode];

  const description = {
    login: "Sign in to access your business dashboard.",
    register: "Set up your business workspace to get started.",
    forgot: "Enter your registered email address and we'll send you a reset code.",
    verify: `Enter the six-digit verification code sent to ${form.email}.`,
    reset: "Choose a strong new password for your EcomVista account.",
  }[mode];

  return (
    <main className="auth-screen">
      <section className="auth-card">
        <div className="auth-brand">
          <div className="auth-logo">EV</div>
          <div>
            <h1>EcomVista</h1>
            <p>See the Data. Make Smarter Decisions.</p>
          </div>
        </div>

        <div className="auth-heading">
          <span className="auth-eyebrow">YOUR BUSINESS INTELLIGENCE SPACE</span>
          <h2>{heading}</h2>
          <p>{description}</p>
        </div>

        <form onSubmit={submit} className="auth-form">
          {isRegister && (
            <>
              <label>
                Your name
                <input
                  name="name"
                  value={form.name}
                  onChange={update}
                  placeholder="Enter your name"
                  autoComplete="name"
                  required
                />
              </label>

              <label>
                Business name
                <input
                  name="businessName"
                  value={form.businessName}
                  onChange={update}
                  placeholder="Enter your business name"
                  required
                />
              </label>

              <label>
                Business category
                <select
                  name="category"
                  value={form.category}
                  onChange={update}
                >
                  {[
                    "Other",
                    "Electronics",
                    "Fashion",
                    "Grocery",
                    "Home & Living",
                    "Beauty",
                    "Sports",
                    "Food & Beverage",
                  ].map((item) => (
                    <option key={item} value={item}>{item}</option>
                  ))}
                </select>
              </label>

              <label>
                Currency
                <select
                  name="currency"
                  value={form.currency}
                  onChange={update}
                >
                  <option value="INR">INR (₹)</option>
                  <option value="USD">USD ($)</option>
                  <option value="EUR">EUR (€)</option>
                  <option value="GBP">GBP (£)</option>
                </select>
              </label>
            </>
          )}

          {(isLogin || isRegister || isForgot || isVerify) && (
            <label>
              Email address
              <input
                type="email"
                name="email"
                value={form.email}
                onChange={update}
                placeholder="you@example.com"
                autoComplete="email"
                readOnly={isVerify}
                required
              />
            </label>
          )}

          {(isLogin || isRegister || isReset) && (
            <label>
              {isReset ? "New password" : "Password"}
              <div className="auth-password-wrap">
                <input
                  type={showPassword ? "text" : "password"}
                  name="password"
                  value={form.password}
                  onChange={update}
                  placeholder={isReset ? "Enter your new password" : "Enter your password"}
                  autoComplete={
                    isLogin ? "current-password" : "new-password"
                  }
                  minLength={8}
                  maxLength={128}
                  required
                />
                <button
                  type="button"
                  className="auth-password-toggle"
                  onClick={() => setShowPassword((visible) => !visible)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  title={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
              {(isRegister || isReset) && (
                <span className="auth-field-hint">
                  Use at least 8 characters.
                </span>
              )}
            </label>
          )}

          {isVerify && (
            <label>
              Six-digit verification code
              <div className="auth-icon-input">
                <ShieldCheck size={18} />
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={otp}
                  onChange={(event) =>
                    setOtp(event.target.value.replace(/\D/g, "").slice(0, 6))
                  }
                  placeholder="Enter 6-digit code"
                  required
                  pattern="[0-9]{6}"
                />
              </div>
              <span className="auth-field-hint">
                The code expires in 10 minutes.
              </span>
            </label>
          )}

          {isReset && (
            <div className="auth-security-note">
              <LockKeyhole size={16} />
              Your verified reset session is secure and expires after 15 minutes.
            </div>
          )}

          {error && (
            <div className="auth-error" role="alert">
              {error}
            </div>
          )}

          {notice && (
            <div className="auth-notice" role="status">
              {notice}
            </div>
          )}

          <button type="submit" disabled={busy} className="auth-submit">
            {busy
              ? "Please wait..."
              : isLogin
                ? "Sign in to EcomVista"
                : isRegister
                  ? "Create business account"
                  : isForgot
                    ? "Send verification code"
                    : isVerify
                      ? "Verify code"
                      : "Reset password"}
          </button>
        </form>

        {isLogin && (
          <div className="auth-forgot-link">
            <button
              type="button"
              onClick={() => changeMode("forgot")}
            >
              Forgot password?
            </button>
          </div>
        )}

        {isVerify && (
          <div className="auth-resend">
            <span>Didn't receive the code?</span>
            <button
              type="button"
              onClick={resendOtp}
              disabled={busy || resendSeconds > 0}
            >
              {resendSeconds > 0
                ? `Resend in ${resendSeconds}s`
                : "Send another code"}
            </button>
          </div>
        )}

        <div className="auth-switch">
          {isLogin && (
            <>
              New to EcomVista?
              <button type="button" onClick={() => changeMode("register")}>
                Create an account
              </button>
            </>
          )}

          {isRegister && (
            <>
              Already have an account?
              <button type="button" onClick={() => changeMode("login")}>
                Sign in
              </button>
            </>
          )}

          {(isForgot || isVerify || isReset) && (
            <button
              type="button"
              className="auth-back-button"
             onClick={() => {
  setOtp("");
  setResetToken("");

  if (recoveryOnly) {
    onCancelRecovery?.();
    return;
  }

  changeMode("login");
}}
            >
              <ArrowLeft size={15} />
            {recoveryOnly ? "Back to My Profile" : "Back to sign in"}
            </button>
          )}
        </div>

        <div className="auth-footer">
          <Mail size={13} />
          <span>Secure access to your EcomVista workspace</span>
        </div>
      </section>
    </main>
  );
}
