/**
 * Cloudflare Pages Function: POST /api/send-device-otp
 * Sends a 6-digit new-device verification OTP using Brevo (300 free/day)
 * with automatic Resend failover.
 *
 * Required Cloudflare Pages Environment Variables (Secrets):
 * - BREVO_API_KEY
 * - BREVO_SENDER_EMAIL (verified sender email in Brevo)
 * - RESEND_API_KEY (optional failover)
 * - RESEND_FROM_EMAIL (optional failover, e.g. "Shinwari Hotel <noreply@yourdomain.com>")
 * - OTP_SIGNING_SECRET (random 32+ char secret for HMAC verification)
 */

interface Env {
  BREVO_API_KEY?: string;
  BREVO_SENDER_EMAIL?: string;
  RESEND_API_KEY?: string;
  RESEND_FROM_EMAIL?: string;
  OTP_SIGNING_SECRET?: string;
}

function generate6DigitOtp(): string {
  const arr = new Uint32Array(1);
  crypto.getRandomValues(arr);
  return String(100000 + (arr[0] % 900000));
}

async function hmacHex(secret: string, data: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(data));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function onRequestPost(context: { request: Request; env: Env }) {
  try {
    const body = (await context.request.json()) as {
      email?: string;
      role?: "staff" | "rider" | "admin";
      deviceLabel?: string;
    };

    const email = (body.email || "").trim().toLowerCase();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return Response.json({ ok: false, error: "Valid email required." }, { status: 400 });
    }

    const otp = generate6DigitOtp();
    const expiresAt = Date.now() + 10 * 60 * 1000; // 10 minutes
    const subject = "Your Shinwari Hotel Verification Code";
    const textBody = `Your verification code is: ${otp}\n\nValid for 10 minutes. Do not share this code with anyone.`;
    const htmlBody = `
      <div style="font-family:system-ui,sans-serif;max-width:420px;margin:0 auto;padding:24px;border:1px solid #e5e7eb;border-radius:12px;">
        <h2 style="margin:0 0 12px;font-size:18px;color:#111827;">Shinwari Hotel Verification</h2>
        <p style="margin:0 0 16px;font-size:14px;color:#4b5563;">
          Use this code to verify your new device (${(body.role || "staff").toUpperCase()}):
        </p>
        <div style="font-size:32px;font-weight:700;letter-spacing:6px;color:#111827;background:#f3f4f6;padding:14px;text-align:center;border-radius:8px;">
          ${otp}
        </div>
        <p style="margin:16px 0 0;font-size:12px;color:#6b7280;">
          Expires in 10 minutes. If you did not request this code, ignore this email.
        </p>
      </div>
    `;

    let sent = false;
    let provider = "";

    // 1. Primary: Brevo (300 free emails/day)
    if (context.env.BREVO_API_KEY && context.env.BREVO_SENDER_EMAIL) {
      const brevoRes = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        headers: {
          "api-key": context.env.BREVO_API_KEY,
          "content-type": "application/json",
          accept: "application/json",
        },
        body: JSON.stringify({
          sender: { name: "Shinwari Hotel", email: context.env.BREVO_SENDER_EMAIL },
          to: [{ email }],
          subject,
          htmlContent: htmlBody,
          textContent: textBody,
        }),
      });
      if (brevoRes.ok) {
        sent = true;
        provider = "brevo";
      }
    }

    // 2. Failover: Resend
    if (!sent && context.env.RESEND_API_KEY && context.env.RESEND_FROM_EMAIL) {
      const resendRes = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${context.env.RESEND_API_KEY}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          from: context.env.RESEND_FROM_EMAIL,
          to: [email],
          subject,
          html: htmlBody,
          text: textBody,
        }),
      });
      if (resendRes.ok) {
        sent = true;
        provider = "resend";
      }
    }

    if (!sent) {
      return Response.json(
        { ok: false, error: "Email provider not configured or rejected request." },
        { status: 503 }
      );
    }

    const secret = context.env.OTP_SIGNING_SECRET || "";
    const verificationToken = secret
      ? await hmacHex(secret, `${email}:${otp}:${expiresAt}`)
      : null;

    return Response.json({
      ok: true,
      provider,
      expiresAt,
      verificationToken,
    });
  } catch {
    return Response.json({ ok: false, error: "Invalid request." }, { status: 400 });
  }
}
