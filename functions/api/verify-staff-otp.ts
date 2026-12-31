/**
 * Cloudflare Pages Function: POST /api/verify-staff-otp
 * Security Fix (H2):
 *   1. Verifies the 6-digit HMAC-SHA256 OTP strictly server-side using OTP_SIGNING_SECRET.
 *   2. Calls `issue_staff_session_after_otp` via `SUPABASE_SERVICE_ROLE_KEY` ONLY
 *      (anon EXECUTE remains revoked so direct RPC OTP bypass is impossible).
 *   3. Locks CORS to the site's exact origin.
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
  return {
    "Access-Control-Allow-Origin": origin === ALLOWED_ORIGIN ? origin : ALLOWED_ORIGIN,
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
      email?: string;
      otp?: string;
      expiresAt?: number;
      verificationToken?: string;
      loginId?: string;
      password?: string;
    };

    const email = (body.email || "").trim().toLowerCase();
    const otp = (body.otp || "").trim();
    const expiresAt = Number(body.expiresAt || 0);
    const token = (body.verificationToken || "").trim();
    const loginId = (body.loginId || "").trim();
    const password = (body.password || "").trim();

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
            "Server key SUPABASE_SERVICE_ROLE_KEY missing hai. Cloudflare Pages Env Vars mein add karein.",
        },
        { status: 503, headers }
      );
    }

    if (!email || !/^\d{6}$/.test(otp) || !token || !expiresAt || !loginId || !password) {
      return Response.json(
        { ok: false, error: "Invalid verification input." },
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
      return Response.json({ ok: false, error: "Incorrect code." }, { status: 401, headers });
    }
    let mismatch = 0;
    for (let i = 0; i < expected.length; i++) {
      mismatch |= expected.charCodeAt(i) ^ token.charCodeAt(i);
    }
    if (mismatch !== 0) {
      return Response.json({ ok: false, error: "Incorrect code." }, { status: 401, headers });
    }

    const rpcRes = await fetch(
      `${baseUrl}/rest/v1/rpc/issue_staff_session_after_otp`,
      {
        method: "POST",
        headers: {
          apikey: serviceRoleKey,
          Authorization: `Bearer ${serviceRoleKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          p_login_id: loginId,
          p_password: password,
        }),
      }
    );

    if (!rpcRes.ok) {
      return Response.json(
        { ok: false, error: "Session create nahi ho saki. Dobara try karein." },
        { status: 500, headers }
      );
    }

    const sessData = (await rpcRes.json()) as {
      ok?: boolean;
      staff_token?: string;
      label?: string;
      error?: string;
    };

    if (!sessData?.ok || !sessData?.staff_token) {
      return Response.json(
        { ok: false, error: sessData?.error || "Session create nahi ho saki." },
        { status: 401, headers }
      );
    }

    return Response.json(
      { ok: true, staff_token: sessData.staff_token, label: sessData.label || "Reception Desk" },
      { status: 200, headers }
    );
  } catch {
    return Response.json({ ok: false, error: "Invalid request." }, { status: 400, headers });
  }
}
