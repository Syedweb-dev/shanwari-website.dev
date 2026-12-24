import fs from "node:fs";
import path from "node:path";

const buildId =
  process.env.CF_PAGES_COMMIT_SHA?.slice(0, 12) ||
  `b${Date.now().toString(36)}`;

try {
  const versionFile = path.join(process.cwd(), "public", "version.json");
  fs.writeFileSync(
    versionFile,
    JSON.stringify({ version: buildId, updatedAt: new Date().toISOString() }, null, 2),
    "utf-8"
  );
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
