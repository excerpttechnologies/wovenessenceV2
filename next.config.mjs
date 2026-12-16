import { validateImageEnv, parseValidOrigin } from './lib/imageUrl.js';

const imageEnv = validateImageEnv();
const remotePatterns = [];
const seenRemote = new Set();

for (const candidate of [
  imageEnv.imageBaseUrl,
  parseValidOrigin(process.env.ERP_MEDIA_ORIGIN),
]) {
  if (!candidate) continue;
  try {
    const u = new URL(candidate);
    const key = `${u.protocol}//${u.hostname}:${u.port || ''}`;
    if (seenRemote.has(key)) continue;
    seenRemote.add(key);
    remotePatterns.push({
      protocol: u.protocol.replace(':', ''),
      hostname: u.hostname,
      ...(u.port ? { port: u.port } : {}),
    });
  } catch {
    // Validated above
  }
}

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  experimental: { authInterrupts: true },
  /* Keep the hot-reload bundle separate from production builds. Running
     `next build` while `next dev` is open otherwise lets both processes write
     `.next`, leaving the dev server referencing chunks the build has removed. */
  distDir: process.env.NODE_ENV === 'development' ? '.next-dev' : '.next',
  images: {
    remotePatterns,
  },
  outputFileTracingExcludes: {
    '*': [
      './public/images/**',
      './public/august_8A_images/**',
      './uploads/**',
      './erpIMG/**',
      './.backups/**',
      './scripts/**',
      './purchase excels/**',
    ],
  },
};
export default nextConfig;
