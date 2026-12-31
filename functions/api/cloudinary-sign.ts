/**
 * Cloudflare Pages Function: POST /api/cloudinary-sign
 * Security Fix (H1):
 *   1. Verifies the caller's staff_token against Supabase `check_staff_session` RPC.
 *   2. Signs upload params with CLOUDINARY_API_SECRET strictly server-side (SHA-1).
 *   3. Never exposes API secret to the browser, stopping unauthorized public uploads.
 */

interface Env {
  CLOUDINARY_API_KEY?: string;
  CLOUDINARY_API_SECRET?: string;
  NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME?: string;
  SUPABASE_URL?: string;
  NEXT_PUBLIC_SUPABASE_URL?: string;
  SUPABASE_ANON_KEY?: string;
  NEXT_PUBLIC_SUPABASE_ANON_KEY?: string;
}

const ALLOWED_ORIGIN = "https://shanwari-website-dev.pages.dev";

async function sha1Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-1", data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function corsHeaders(request: Request): Record<string, string> {
  const origin = request.headers.get("Origin") || "";
  return {
    "Access-Control-Allow-Origin": origin === ALLOWED_ORIGIN ? origin : ALLOWED_ORIGIN,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, X-Staff-Token",
    "Cache-Control": "no-store",
  };
}

export async function onRequestOptions(context: { request: Request }) {
  return new Response(null, { status: 204, headers: corsHeaders(context.request) });
}

export async function onRequestPost(context: { request: Request; env: Env }) {
  const headers = corsHeaders(context.request);
  const apiKey = context.env.CLOUDINARY_API_KEY || "";
  const apiSecret = context.env.CLOUDINARY_API_SECRET || "";
  const cloudName = context.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME || "";

  if (!apiKey || !apiSecret || !cloudName) {
    return Response.json(
      { ok: false, error: "Cloudinary signing keys not configured." },
      { status: 503, headers }
    );
  }

  const staffToken = (context.request.headers.get("X-Staff-Token") || "").trim();
  const baseUrl = (
    context.env.SUPABASE_URL ||
    context.env.NEXT_PUBLIC_SUPABASE_URL ||
    ""
  ).replace(/\/+$/, "");
  const anonKey =
    context.env.SUPABASE_ANON_KEY ||
    context.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    "";

  if (!staffToken || !baseUrl || !anonKey) {
    return Response.json(
      { ok: false, error: "Unauthorized upload request." },
      { status: 401, headers }
    );
  }

  try {
    const checkRes = await fetch(`${baseUrl}/rest/v1/rpc/check_staff_session`, {
      method: "POST",
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${anonKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ p_staff_token: staffToken }),
    });

    if (!checkRes.ok) {
      return Response.json(
        { ok: false, error: "Session expired. Please sign in again." },
        { status: 401, headers }
      );
    }

    const checkData = (await checkRes.json()) as { valid?: boolean } | boolean;
    const isValid =
      checkData === true ||
      (typeof checkData === "object" && checkData !== null && checkData.valid === true);

    if (!isValid) {
      return Response.json(
        { ok: false, error: "Unauthorized staff session." },
        { status: 401, headers }
      );
    }

    const folder = "shinwari_menu";
    const timestamp = Math.floor(Date.now() / 1000);
    const paramsToSign = `folder=${folder}&timestamp=${timestamp}${apiSecret}`;
    const signature = await sha1Hex(paramsToSign);

    return Response.json(
      { ok: true, cloudName, apiKey, folder, timestamp, signature },
      { status: 200, headers }
    );
  } catch {
    return Response.json(
      { ok: false, error: "Unable to sign upload request." },
      { status: 500, headers }
    );
  }
}
