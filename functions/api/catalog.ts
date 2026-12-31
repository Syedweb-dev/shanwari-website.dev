/**
 * Cloudflare Pages Function: GET /api/catalog
 *
 * Edge Server Load-Coalescing Gateway for Shinwari Hotel:
 *   1. Cloudflare Edge Cache (caches.default): serves public catalog/settings
 *      from the nearest edge node RAM for 30s (+ 5min stale-while-revalidate),
 *      so 1,000 simultaneous visitors produce ~1 DB hit instead of 4,000.
 *   2. Single-Flight Request Coalescing: concurrent cold-cache requests in the
 *      same isolate share 1 single upstream Supabase Promise.
 *   3. 1-Shot Bundled RPC: calls `get_public_bootstrap_bundle` (1 SQL call
 *      returning settings + sla + categories + products). Automatically falls
 *      back to parallel table fetches if the RPC hasn't been installed yet.
 *   4. ETag / 304 Not Modified: returns 0 body bytes when unchanged (egress saver).
 */

interface Env {
  NEXT_PUBLIC_SUPABASE_URL?: string;
  NEXT_PUBLIC_SUPABASE_ANON_KEY?: string;
  SUPABASE_URL?: string;
  SUPABASE_ANON_KEY?: string;
}

interface CatalogBundle {
  settings: unknown;
  sla: unknown;
  categories: unknown[];
  products: unknown[];
  server_ts: number;
  source: "rpc_bundle" | "parallel_bundle";
}

const EDGE_CACHE_KEY_URL = "https://shinwari-edge-internal.local/api/catalog/v124";
const inFlightMap = new Map<string, Promise<{ body: string; etag: string }>>();

function fnv1aHash(str: string): string {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return `"sw-${h.toString(36)}-${str.length.toString(36)}"`;
}

async function fetchFromSupabase(
  baseUrl: string,
  anonKey: string
): Promise<CatalogBundle> {
  const headers: Record<string, string> = {
    apikey: anonKey,
    Authorization: `Bearer ${anonKey}`,
    "Content-Type": "application/json",
    Accept: "application/json",
  };

  const rpcRes = await fetch(`${baseUrl}/rest/v1/rpc/get_public_bootstrap_bundle`, {
    method: "POST",
    headers,
    body: "{}",
  });

  if (rpcRes.ok) {
    const data = (await rpcRes.json()) as {
      settings?: unknown;
      sla?: unknown;
      categories?: unknown[];
      products?: unknown[];
      server_ts?: number;
    };
    return {
      settings: data?.settings ?? null,
      sla: data?.sla ?? null,
      categories: Array.isArray(data?.categories) ? data.categories : [],
      products: Array.isArray(data?.products) ? data.products : [],
      server_ts: data?.server_ts ?? Math.floor(Date.now() / 1000),
      source: "rpc_bundle",
    };
  }

  const [sRes, slaRes, cRes, pRes] = await Promise.all([
    fetch(`${baseUrl}/rest/v1/site_settings?id=eq.1&select=*`, { headers }),
    fetch(`${baseUrl}/rest/v1/sla_settings?id=eq.1&select=*`, { headers }),
    fetch(
      `${baseUrl}/rest/v1/categories?is_active=eq.true&select=*&order=sort_order.asc`,
      { headers }
    ),
    fetch(`${baseUrl}/rest/v1/products?select=*&order=sort_order.asc`, { headers }),
  ]);

  const [sData, slaData, cData, pData] = await Promise.all([
    sRes.ok ? sRes.json() : [],
    slaRes.ok ? slaRes.json() : [],
    cRes.ok ? cRes.json() : [],
    pRes.ok ? pRes.json() : [],
  ]);

  return {
    settings: Array.isArray(sData) ? sData[0] ?? null : null,
    sla: Array.isArray(slaData) ? slaData[0] ?? null : null,
    categories: Array.isArray(cData) ? cData : [],
    products: Array.isArray(pData) ? pData : [],
    server_ts: Math.floor(Date.now() / 1000),
    source: "parallel_bundle",
  };
}

function getEdgeCache(): Cache | null {
  try {
    const c = (globalThis as unknown as { caches?: { default?: Cache } }).caches;
    return c?.default ?? null;
  } catch {
    return null;
  }
}

export async function onRequestGet(context: {
  request: Request;
  env: Env;
  waitUntil?: (p: Promise<unknown>) => void;
}): Promise<Response> {
  const { request, env, waitUntil } = context;

  const baseUrl = (env.SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL || "").replace(
    /\/+$/,
    ""
  );
  const anonKey = env.SUPABASE_ANON_KEY || env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";

  if (!baseUrl || !anonKey || baseUrl.includes("placeholder.supabase.co")) {
    return new Response(
      JSON.stringify({ error: "Supabase env vars missing on edge gateway" }),
      {
        status: 503,
        headers: {
          "Content-Type": "application/json",
          "Cache-Control": "no-store",
        },
      }
    );
  }

  const ifNoneMatch = request.headers.get("If-None-Match");
  const edgeCache = getEdgeCache();
  const cacheReq = new Request(EDGE_CACHE_KEY_URL, { method: "GET" });

  if (edgeCache) {
    const cached = await edgeCache.match(cacheReq);
    if (cached) {
      const cachedEtag = cached.headers.get("ETag") || "";
      if (ifNoneMatch && cachedEtag && ifNoneMatch === cachedEtag) {
        return new Response(null, {
          status: 304,
          headers: {
            ETag: cachedEtag,
            "Cache-Control": "public, max-age=15, s-maxage=30, stale-while-revalidate=300",
            "X-Shinwari-Edge": "HIT-304",
          },
        });
      }
      const out = new Response(cached.body, cached);
      out.headers.set("X-Shinwari-Edge", "HIT");
      return out;
    }
  }

  const flightKey = "catalog_bundle_v124";
  let pending = inFlightMap.get(flightKey);
  if (!pending) {
    pending = (async () => {
      try {
        const bundle = await fetchFromSupabase(baseUrl, anonKey);
        const body = JSON.stringify(bundle);
        const etag = fnv1aHash(body);
        return { body, etag };
      } finally {
        inFlightMap.delete(flightKey);
      }
    })();
    inFlightMap.set(flightKey, pending);
  }

  try {
    const { body, etag } = await pending;

    const responseHeaders = new Headers({
      "Content-Type": "application/json; charset=utf-8",
      ETag: etag,
      "Cache-Control": "public, max-age=15, s-maxage=30, stale-while-revalidate=300",
      "X-Shinwari-Edge": "MISS-COALESCED",
    });

    const fullRes = new Response(body, { status: 200, headers: responseHeaders });

    if (edgeCache) {
      const putPromise = edgeCache.put(cacheReq, fullRes.clone());
      if (waitUntil) waitUntil(putPromise);
      else await putPromise;
    }

    if (ifNoneMatch && ifNoneMatch === etag) {
      return new Response(null, {
        status: 304,
        headers: {
          ETag: etag,
          "Cache-Control": "public, max-age=15, s-maxage=30, stale-while-revalidate=300",
          "X-Shinwari-Edge": "MISS-304",
        },
      });
    }

    return fullRes;
  } catch (err) {
    return new Response(
      JSON.stringify({
        error: err instanceof Error ? err.message : "Edge gateway upstream error",
      }),
      {
        status: 502,
        headers: {
          "Content-Type": "application/json",
          "Cache-Control": "no-store",
        },
      }
    );
  }
}
