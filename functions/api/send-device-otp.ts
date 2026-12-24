/**
 * Cloudflare Pages Function: POST /api/send-device-otp
 * Priority order:
 *   1. Google Apps Script (100/day free, instant, zero activation wait)
 *   2. Brevo (300/day free failover)
 *   3. Resend (100/day free failover)
 * Returns specific non-secret diagnostic messages if a provider rejects or env vars are missing.
 */

interface Env {
  APPS_SCRIPT_URL?: string;
  APPS_SCRIPT_SECRET?: string;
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
      role?: "staff" | "rider" | "admin" | "reset";
    };

    const email = (body.email || "").trim().toLowerCase();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return Response.json({ ok: false, error: "Valid email required." }, { status: 400 });
    }

    const otp = generate6DigitOtp();
    const expiresAt = Date.now() + 10 * 60 * 1000;
    const isReset = body.role === "reset";
    const subject = isReset
      ? "Shinwari Hotel Password Reset Code"
      : "Your Shinwari Hotel Verification Code";
    const heading = isReset ? "Password Reset Code" : "Shinwari Hotel Verification";
    const subtitle = isReset
      ? "Use this 6-digit code to reset your Control Panel password:"
      : `Use this code to verify your login (${(body.role || "staff").toUpperCase()}):`;
    const textBody = `${subtitle}\n\n${otp}\n\nValid for 10 minutes. Do not share this code.`;
    const htmlBody = `
      <div style="font-family:system-ui,sans-serif;max-width:420px;margin:0 auto;padding:24px;border:1px solid #e5e7eb;border-radius:12px;">
        <h2 style="margin:0 0 12px;font-size:18px;color:#111827;">${heading}</h2>
        <p style="margin:0 0 16px;font-size:14px;color:#4b5563;">${subtitle}</p>
        <div style="font-size:32px;font-weight:700;letter-spacing:6px;color:#111827;background:#f3f4f6;padding:14px;text-align:center;border-radius:8px;">
          ${otp}
        </div>
        <p style="margin:16px 0 0;font-size:12px;color:#6b7280;">
          Expires in 10 minutes. If you did not request this code, ignore this email.
        </p>
      </div>
    `;

    const reasons: string[] = [];
    let sent = false;
    let provider = "";

    const appsScriptUrl = (context.env.APPS_SCRIPT_URL || "").trim();
    const appsScriptSecret = (context.env.APPS_SCRIPT_SECRET || "").trim();
    const brevoKey = (context.env.BREVO_API_KEY || "").trim();
    const brevoSender = (context.env.BREVO_SENDER_EMAIL || "").trim();
    const resendKey = (context.env.RESEND_API_KEY || "").trim();
    const resendFrom = (context.env.RESEND_FROM_EMAIL || "").trim();

    // 1. Primary: Google Apps Script (free Gmail sender, zero approval wait)
    if (appsScriptUrl && appsScriptSecret) {
      try {
        const gsRes = await fetch(appsScriptUrl, {
          method: "POST",
          redirect: "follow",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            secret: appsScriptSecret,
            to: email,
            subject,
            html: htmlBody,
            text: textBody,
          }),
        });
        const gsText = await gsRes.text();
        let gsJson: { ok?: boolean; error?: string } | null = null;
        try {
          gsJson = JSON.parse(gsText);
        } catch {
          gsJson = null;
        }
        if (gsRes.ok && gsJson?.ok) {
          sent = true;
          provider = "gmail-apps-script";
        } else {
          reasons.push(
            `AppsScript ${gsRes.status}: ${gsJson?.error || gsText.slice(0, 140)}`
          );
        }
      } catch (e) {
        reasons.push(`AppsScript network error: ${String(e).slice(0, 120)}`);
      }
    } else {
      reasons.push("Missing APPS_SCRIPT_URL or APPS_SCRIPT_SECRET");
    }

    // 2. Failover: Brevo
    if (!sent && brevoKey && brevoSender) {
      const brevoRes = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        headers: {
          "api-key": brevoKey,
          "content-type": "application/json",
          accept: "application/json",
        },
        body: JSON.stringify({
          sender: { name: "Shinwari Hotel", email: brevoSender },
          to: [{ email }],
          subject,
          htmlContent: htmlBody,
          textContent: textBody,
        }),
      });
      if (brevoRes.ok) {
        sent = true;
        provider = "brevo";
      } else {
        const errTxt = (await brevoRes.text()).slice(0, 160);
        reasons.push(`Brevo ${brevoRes.status}: ${errTxt}`);
      }
    }

    // 3. Failover: Resend
    if (!sent && resendKey && resendFrom) {
      const resendRes = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendKey}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          from: resendFrom,
          to: [email],
          subject,
          html: htmlBody,
          text: textBody,
        }),
      });
      if (resendRes.ok) {
        sent = true;
        provider = "resend";
      } else {
        const errTxt = (await resendRes.text()).slice(0, 160);
        reasons.push(`Resend ${resendRes.status}: ${errTxt}`);
      }
    }

    if (!sent) {
      return Response.json(
        { ok: false, error: reasons.join(" | ") },
        { status: 503 }
      );
    }

    const secret = (context.env.OTP_SIGNING_SECRET || "").trim();
    if (!secret) {
      return Response.json(
        { ok: false, error: "Missing OTP_SIGNING_SECRET env var in Cloudflare Pages." },
        { status: 503 }
      );
    }

    const verificationToken = await hmacHex(secret, `${email}:${otp}:${expiresAt}`);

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
