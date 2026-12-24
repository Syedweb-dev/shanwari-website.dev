/**
 * Cloudflare Pages Function: POST /api/verify-device-otp
 * Verifies the 6-digit email OTP strictly server-side using HMAC-SHA256.
 * Never exposes OTP_SIGNING_SECRET to the browser.
 */

interface Env {
  OTP_SIGNING_SECRET?: string;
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
      otp?: string;
      expiresAt?: number;
      verificationToken?: string;
    };

    const email = (body.email || "").trim().toLowerCase();
    const otp = (body.otp || "").trim();
    const expiresAt = Number(body.expiresAt || 0);
    const token = (body.verificationToken || "").trim();
    const secret = context.env.OTP_SIGNING_SECRET || "";

    if (!secret) {
      return Response.json(
        { ok: false, error: "OTP_SIGNING_SECRET is not configured." },
        { status: 503 }
      );
    }

    if (!email || !/^\d{6}$/.test(otp) || !token || !expiresAt) {
      return Response.json({ ok: false, error: "Invalid verification input." }, { status: 400 });
    }

    if (Date.now() > expiresAt) {
      return Response.json({ ok: false, error: "Code expired. Request a new code." }, { status: 401 });
    }

    const expected = await hmacHex(secret, `${email}:${otp}:${expiresAt}`);
    if (expected.length !== token.length) {
      return Response.json({ ok: false, error: "Incorrect code." }, { status: 401 });
    }

    // Constant-time comparison
    let mismatch = 0;
    for (let i = 0; i < expected.length; i++) {
      mismatch |= expected.charCodeAt(i) ^ token.charCodeAt(i);
    }
    if (mismatch !== 0) {
      return Response.json({ ok: false, error: "Incorrect code." }, { status: 401 });
    }

    return Response.json({ ok: true, email });
  } catch {
    return Response.json({ ok: false, error: "Invalid request." }, { status: 400 });
  }
}
