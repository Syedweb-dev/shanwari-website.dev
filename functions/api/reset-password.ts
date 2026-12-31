/**
 * Cloudflare Pages Function: POST /api/reset-password
 * Security Fix (C1 + M2):
 *   1. Verifies the HMAC-SHA256 OTP proof strictly server-side using OTP_SIGNING_SECRET.
 *   2. Enforces strong password policy (Staff min 10 chars, Rider PIN min 6 chars).
 *   3. Updates the account via Supabase `service_role` key ONLY (anon EXECUTE is revoked).
 *   4. Locks CORS to the site's own origin.
 */

interface Env {
  OTP_SIGNING_SECRET?: string;
  SUPABASE_URL?: string;
  NEXT_PUBLIC_SUPABASE_URL?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
}

const ALLOWED_ORIGIN = "https://shanwari-website-dev.pages.dev";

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

function corsHeaders(request: Request): Record<string, string> {
  const origin = request.headers.get("Origin") || "";
  const allowed = origin === ALLOWED_ORIGIN ? origin : ALLOWED_ORIGIN;
  return {
    "Access-Control-Allow-Origin": allowed,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Cache-Control": "no-store",
  };
}

export async function onRequestOptions(context: { request: Request }) {
  return new Response(null, { status: 204, headers: corsHeaders(context.request) });
}

export async function onRequestPost(context: { request: Request; env: Env }) {
  const headers = corsHeaders(context.request);
  try {
    const body = (await context.request.json()) as {
      role?: "staff" | "rider";
      riderId?: string | null;
      email?: string;
      otp?: string;
      expiresAt?: number;
      verificationToken?: string;
      newPassword?: string;
    };

    const role = body.role === "rider" ? "rider" : "staff";
    const riderId = role === "rider" ? (body.riderId || "").trim() : null;
    const email = (body.email || "").trim().toLowerCase();
    const otp = (body.otp || "").trim();
    const expiresAt = Number(body.expiresAt || 0);
    const token = (body.verificationToken || "").trim();
    const newPassword = (body.newPassword || "").trim();

    const secret = context.env.OTP_SIGNING_SECRET || "";
    const baseUrl = (
      context.env.SUPABASE_URL ||
      context.env.NEXT_PUBLIC_SUPABASE_URL ||
      ""
    ).replace(/\/+$/, "");
    const serviceRoleKey = context.env.SUPABASE_SERVICE_ROLE_KEY || "";

    if (!secret || !baseUrl || !serviceRoleKey) {
      return Response.json(
        {
          ok: false,
          error:
            "Server reset configuration pending. Please contact the administrator.",
        },
        { status: 503, headers }
      );
    }

    const minLen = role === "rider" ? 6 : 10;
    if (newPassword.length < minLen) {
      return Response.json(
        {
          ok: false,
          error:
            role === "rider"
              ? "Rider PIN kam az kam 6 characters ka hona chahiye."
              : "Staff password kam az kam 10 characters ka hona chahiye.",
        },
        { status: 400, headers }
      );
    }

    if (!email || !/^\d{6}$/.test(otp) || !token || !expiresAt) {
      return Response.json(
        { ok: false, error: "Invalid verification details." },
        { status: 400, headers }
      );
    }

    if (Date.now() > expiresAt) {
      return Response.json(
        { ok: false, error: "Code expired. Request a new code." },
        { status: 401, headers }
      );
    }

    const expected = await hmacHex(secret, `${email}:${otp}:${expiresAt}`);
    if (expected.length !== token.length) {
      return Response.json(
        { ok: false, error: "Incorrect verification code." },
        { status: 401, headers }
      );
    }
    let mismatch = 0;
    for (let i = 0; i < expected.length; i++) {
      mismatch |= expected.charCodeAt(i) ^ token.charCodeAt(i);
    }
    if (mismatch !== 0) {
      return Response.json(
        { ok: false, error: "Incorrect verification code." },
        { status: 401, headers }
      );
    }

    const rpcRes = await fetch(
      `${baseUrl}/rest/v1/rpc/reset_account_password_with_otp`,
      {
        method: "POST",
        headers: {
          apikey: serviceRoleKey,
          Authorization: `Bearer ${serviceRoleKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          p_role: role,
          p_rider_id: riderId || null,
          p_new_password: newPassword,
        }),
      }
    );

    if (!rpcRes.ok) {
      return Response.json(
        { ok: false, error: "Password reset could not be completed." },
        { status: 500, headers }
      );
    }

    const rpcJson = (await rpcRes.json()) as { ok?: boolean; error?: string };
    if (!rpcJson?.ok) {
      return Response.json(
        { ok: false, error: rpcJson?.error || "Password reset failed." },
        { status: 400, headers }
      );
    }

    return Response.json({ ok: true }, { status: 200, headers });
  } catch {
    return Response.json(
      { ok: false, error: "Invalid request." },
      { status: 400, headers }
    );
  }
}
