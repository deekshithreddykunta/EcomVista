import React, { useEffect, useState } from "react";
import { authApi } from "./services/api";
import { useAuth } from "./context/useAuth.js";

export default function AcceptInvitation() {
  const { acceptInvitation } = useAuth();

  const [invitation, setInvitation] = useState(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const token = new URLSearchParams(window.location.search).get("token");

  useEffect(() => {
    let active = true;

    async function loadInvitation() {
      if (!token) {
        setError("This invitation link is missing its security token.");
        setLoading(false);
        return;
      }

      try {
        const response = await authApi.getInvitationPreview(token);

        if (active) {
          setInvitation(response.data.invitation);
        }
      } catch (err) {
        if (active) {
          setError(
            err.response?.data?.message ||
            "This invitation is invalid, expired or already used."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    loadInvitation();

    return () => {
      active = false;
    };
  }, [token]);

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");

    if (!token || !invitation) return;

    if (invitation.requiresPassword) {
      if (password.length < 8) {
        setError("Your password must contain at least 8 characters.");
        return;
      }

      if (password !== confirmPassword) {
        setError("The passwords do not match.");
        return;
      }
    }

    setSubmitting(true);

    try {
      await acceptInvitation({
        token,
        ...(invitation.requiresPassword ? { password } : {}),
      });

      window.location.replace("/");
    } catch (err) {
      setError(
        err.response?.data?.message ||
        err.message ||
        "Unable to accept this invitation. Please try again."
      );
      setSubmitting(false);
    }
  }

  const styles = {
    page: {
      minHeight: "100vh",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      padding: "24px",
      background: "#f5f6fa",
      fontFamily: "'DM Sans', sans-serif",
      color: "#222a55",
    },
    card: {
      width: "100%",
      maxWidth: "470px",
      padding: "36px",
      borderRadius: "20px",
      background: "#ffffff",
      boxShadow: "0 16px 50px rgba(34,42,85,0.09)",
      border: "1px solid #e9ebf3",
    },
    input: {
      width: "100%",
      boxSizing: "border-box",
      padding: "13px 14px",
      marginTop: "7px",
      border: "1px solid #dfe2ed",
      borderRadius: "10px",
      fontSize: "14px",
      outlineColor: "#6478f5",
    },
    button: {
      width: "100%",
      border: 0,
      borderRadius: "10px",
      padding: "14px",
      marginTop: "22px",
      background: "#6478f5",
      color: "#ffffff",
      fontWeight: 700,
      fontSize: "15px",
      cursor: submitting ? "not-allowed" : "pointer",
      opacity: submitting ? 0.7 : 1,
    },
    label: {
      display: "block",
      marginTop: "17px",
      fontSize: "13px",
      fontWeight: 700,
    },
  };

  return (
    <main style={styles.page}>
      <section style={styles.card}>
        <div
          style={{
            fontSize: "13px",
            fontWeight: 800,
            color: "#6478f5",
            letterSpacing: "1.5px",
          }}
        >
          ECOMVISTA
        </div>

        <h1 style={{ fontSize: "26px", margin: "12px 0 8px" }}>
          Accept your invitation
        </h1>

        <p style={{ color: "#737b98", fontSize: "14px", lineHeight: 1.6 }}>
          Join your business workspace and access the modules assigned to your
          role.
        </p>

        {loading ? (
          <p style={{ marginTop: "28px", color: "#737b98" }}>
            Checking your invitation...
          </p>
        ) : error && !invitation ? (
          <div
            role="alert"
            style={{
              marginTop: "24px",
              padding: "13px",
              borderRadius: "10px",
              background: "#fff0f0",
              color: "#b42318",
              fontSize: "14px",
            }}
          >
            {error}
          </div>
        ) : invitation ? (
          <form onSubmit={handleSubmit}>
            <div
              style={{
                marginTop: "24px",
                padding: "17px",
                borderRadius: "12px",
                background: "#f5f6fa",
              }}
            >
              <div style={{ fontSize: "18px", fontWeight: 700 }}>
                {invitation.name}
              </div>

              <div
                style={{
                  marginTop: "5px",
                  color: "#737b98",
                  fontSize: "14px",
                }}
              >
                {invitation.email}
              </div>

              <div style={{ marginTop: "13px", fontSize: "13px" }}>
                <strong>Business:</strong> {invitation.businessName}
              </div>

              <div style={{ marginTop: "8px", fontSize: "13px" }}>
                <strong>Assigned roles:</strong>{" "}
                {(invitation.roles || [])
                  .map((role) => String(role).replaceAll("_", " "))
                  .join(", ")}
              </div>
            </div>

            {invitation.requiresPassword ? (
              <>
                <p
                  style={{
                    fontSize: "13px",
                    color: "#737b98",
                    lineHeight: 1.6,
                    marginTop: "20px",
                  }}
                >
                  Create a password for your new EcomVista account. It must
                  contain at least 8 characters.
                </p>

                <label style={styles.label} htmlFor="invite-password">
                  Create password
                </label>
                <input
                  id="invite-password"
                  style={styles.input}
                  type="password"
                  autoComplete="new-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  minLength={8}
                  required
                />

                <label
                  style={styles.label}
                  htmlFor="invite-confirm-password"
                >
                  Confirm password
                </label>
                <input
                  id="invite-confirm-password"
                  style={styles.input}
                  type="password"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  minLength={8}
                  required
                />
              </>
            ) : (
              <p
                style={{
                  marginTop: "20px",
                  color: "#737b98",
                  fontSize: "13px",
                  lineHeight: 1.6,
                }}
              >
                Your existing account password will remain unchanged.
                Accepting this invitation connects this business and its
                assigned roles to your account.
              </p>
            )}

            {error && (
              <div
                role="alert"
                style={{
                  marginTop: "16px",
                  color: "#b42318",
                  fontSize: "13px",
                }}
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              style={styles.button}
              disabled={submitting}
            >
              {submitting ? "Accepting invitation..." : "Accept invitation"}
            </button>
          </form>
        ) : null}

        <p
          style={{
            marginTop: "24px",
            color: "#9298ad",
            fontSize: "12px",
            textAlign: "center",
          }}
        >
          E-Commerce Intelligence and Decision Optimization Platform
        </p>
      </section>
    </main>
  );
}
