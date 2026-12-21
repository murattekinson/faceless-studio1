import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // İkinci bir dev server'ı (ör. port 3001) ayrı build klasörüyle çalıştırmak için:
  // NEXT_DIST_DIR=.next-3001 npx next dev -p 3001
  distDir: process.env.NEXT_DIST_DIR || ".next",
};

export default nextConfig;
