import fs from "node:fs";
import path from "node:path";

/**
 * Deterministic build ID so Next.js multi-pass builds NEVER write mismatched
 * versions between NEXT_PUBLIC_BUILD_ID and public/version.json (fixes the
 * infinite "New update available" banner loop in v128).
 */
const buildId =
  process.env.CF_PAGES_COMMIT_SHA?.slice(0, 12) ||
  process.env.NEXT_PUBLIC_BUILD_ID ||
  "shinwari-v140";

try {
  const versionFile = path.join(process.cwd(), "public", "version.json");
  const nextPayload = JSON.stringify({ version: buildId }, null, 2);
  let shouldWrite = true;
  if (fs.existsSync(versionFile)) {
    const existing = fs.readFileSync(versionFile, "utf-8");
    if (existing.trim() === nextPayload.trim()) shouldWrite = false;
  }
  if (shouldWrite) {
    fs.writeFileSync(versionFile, nextPayload, "utf-8");
  }
} catch {
  // ignore in read-only environments
}

/** @type {import('next').NextConfig} */
const nextConfig = {
  output: "export",
  productionBrowserSourceMaps: false,
  poweredByHeader: false,
  env: {
    NEXT_PUBLIC_BUILD_ID: buildId,
  },
  compiler: {
    removeConsole: {
      exclude: ["error"],
    },
  },
  images: {
    unoptimized: true,
  },
  trailingSlash: true,
};

export default nextConfig;
