import nodemailer from "nodemailer";

function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, (character) => {
    const entities = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };

    return entities[character];
  });
}

function createEmailTransport() {
  const {
    SMTP_HOST,
    SMTP_PORT,
    SMTP_SECURE,
    SMTP_USER,
    SMTP_PASS,
  } = process.env;

  if (!SMTP_HOST || !SMTP_PORT || !SMTP_USER || !SMTP_PASS) {
    throw new Error("Email service is not configured.");
  }

  const port = Number(SMTP_PORT);

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("Email service configuration is invalid.");
  }

  return nodemailer.createTransport({
    host: SMTP_HOST,
    port,
    secure: String(SMTP_SECURE).toLowerCase() === "true",
    auth: {
      user: SMTP_USER,
      pass: SMTP_PASS,
    },
    connectionTimeout: 15000,
    greetingTimeout: 15000,
    socketTimeout: 20000,
  });
}

async function sendEmail({ to, subject, text, html }) {
  const brevoApiKey = process.env.BREVO_API_KEY;

  if (brevoApiKey) {
    const fromEmail = process.env.BREVO_FROM_EMAIL;

    if (!fromEmail) {
      throw new Error("Brevo sender email is not configured.");
    }

    const fromName = process.env.BREVO_FROM_NAME || "EcomVista";

    const recipients = (Array.isArray(to) ? to : [to]).map(
      (recipient) =>
        typeof recipient === "string"
          ? { email: recipient }
          : recipient
    );

    const response = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: {
        "api-key": brevoApiKey,
        accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        sender: {
          name: fromName,
          email: fromEmail,
        },
        to: recipients,
        subject,
        ...(html ? { htmlContent: html } : { textContent: text }),
        replyTo: {
          name: fromName,
          email: fromEmail,
        },
      }),
    });

    const responseText = await response.text();

    let result;
    try {
      result = responseText ? JSON.parse(responseText) : {};
    } catch {
      result = {};
    }

    if (!response.ok) {
      const detail =
        result.message ||
        result.code ||
        `HTTP ${response.status}`;

      throw new Error(`Brevo email request failed: ${detail}`);
    }

    return result;
  }

  const apiKey = process.env.RESEND_API_KEY;

  if (apiKey) {
    const from =
      process.env.RESEND_FROM_EMAIL ||
      "EcomVista <onboarding@resend.dev>";

    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: Array.isArray(to) ? to : [to],
        subject,
        text,
        html,
      }),
    });

    const responseText = await response.text();

    let result;
    try {
      result = responseText ? JSON.parse(responseText) : {};
    } catch {
      result = {};
    }

    if (!response.ok) {
      const detail =
        result.message ||
        result.name ||
        `HTTP ${response.status}`;

      throw new Error(`Resend email request failed: ${detail}`);
    }

    return result;
  }

  const transporter = createEmailTransport();

  try {
    return await transporter.sendMail({
      from: process.env.MAIL_FROM || process.env.SMTP_USER,
      to,
      subject,
      text,
      html,
    });
  } finally {
    transporter.close();
  }
}

export async function sendPasswordResetOtpEmail({
  to,
  name,
  otp,
}) {
  if (
    typeof to !== "string" ||
    typeof otp !== "string" ||
    !/^\d{6}$/.test(otp)
  ) {
    throw new Error("Invalid password-reset email details.");
  }

  const safeName = escapeHtml(name || "there");

  await sendEmail({
    to,
    subject: "Your EcomVista password reset code",
    text: [
      `Hello ${name || "there"},`,
      "",
      `Your EcomVista password reset code is: ${otp}`,
      "",
      "This code expires in 10 minutes.",
      "If you did not request this, you can ignore this email.",
      "",
      "EcomVista",
      "See the Data. Make Smarter Decisions.",
    ].join("\n"),
    html: `
      <div style="font-family:Arial,sans-serif;max-width:520px;margin:24px auto;padding:28px;color:#222a55;border:1px solid #e7e9f2;border-radius:16px;">
        <h2 style="margin-top:0;">EcomVista</h2>
        <p>Hello ${safeName},</p>
        <p>Use the following code to reset your EcomVista password:</p>
        <div style="margin:24px 0;padding:18px;background:#f5f6fa;border-radius:12px;text-align:center;font-size:30px;font-weight:700;letter-spacing:8px;color:#222a55;">
          ${otp}
        </div>
        <p>This code expires in <strong>10 minutes</strong>.</p>
        <p>If you did not request this, you can safely ignore this email.</p>
        <p style="margin-top:28px;color:#6478f5;font-weight:600;">See the Data. Make Smarter Decisions.</p>
      </div>
    `,
  });
}

export async function sendEmployeeInvitationEmail({
  to,
  name,
  businessName,
  roles,
  invitationLink,
  expiresAt,
}) {
  if (
    typeof to !== "string" ||
    typeof invitationLink !== "string" ||
    !Array.isArray(roles) ||
    roles.length === 0
  ) {
    throw new Error("Invalid employee invitation email details.");
  }

  const safeName = escapeHtml(name || "there");
  const safeBusinessName = escapeHtml(
    businessName || "EcomVista Business"
  );
  const safeRoles = roles.map((role) =>
    escapeHtml(role.replaceAll("_", " "))
  );

  await sendEmail({
    to,
    subject: "You're invited to join EcomVista",
    text: [
      `Hello ${name || "there"},`,
      "",
      `You have been invited to join ${businessName || "an EcomVista business"}.`,
      "",
      `Assigned roles: ${roles.join(", ")}`,
      "",
      "Accept your invitation and create your password using this link:",
      invitationLink,
      "",
      `This invitation expires on ${expiresAt ? new Date(expiresAt).toLocaleString() : "the stated expiry date"}.`,
      "",
      "If you were not expecting this invitation, you can ignore this email.",
      "",
      "EcomVista",
      "See the Data. Make Smarter Decisions.",
    ].join("\n"),
    html: `
      <div style="font-family:Arial,sans-serif;max-width:540px;margin:24px auto;padding:28px;color:#222a55;border:1px solid #e7e9f2;border-radius:16px;">
        <h2 style="margin-top:0;">EcomVista</h2>
        <p>Hello ${safeName},</p>
        <p>You have been invited to join <strong>${safeBusinessName}</strong>.</p>
        <p>Your assigned responsibilities:</p>
        <ul>
          ${safeRoles.map((role) => `<li>${role}</li>`).join("")}
        </ul>
        <p>Accept the invitation to activate your employee account.</p>
        <div style="margin:28px 0;text-align:center;">
          <a href="${escapeHtml(invitationLink)}"
            style="display:inline-block;padding:14px 24px;background:#6478f5;color:#ffffff;text-decoration:none;border-radius:10px;font-weight:700;">
            Accept Invitation
          </a>
        </div>
        <p style="font-size:13px;color:#737b91;">
          This invitation expires on ${escapeHtml(expiresAt ? new Date(expiresAt).toLocaleString() : "the stated expiry date")}.
        </p>
        <p style="font-size:12px;color:#737b91;">If you were not expecting this invitation, you can ignore this email.</p>
        <p style="margin-top:28px;color:#6478f5;font-weight:600;">See the Data. Make Smarter Decisions.</p>
      </div>
    `,
  });
}
