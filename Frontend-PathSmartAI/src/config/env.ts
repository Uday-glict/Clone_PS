/**
 * One place for the backend origin used by the app.
 *
 * Set VITE_API_BASE_URL to the public API URL (no trailing slash, no /api/v1
 * prefix) in Vercel or in `.env.production`. Local development falls back to
 * http://localhost:3000.
 */
const LOCAL_API_BASE_URL = "http://localhost:3000";

function normalizeBaseUrl(value: string | undefined, fallback: string): string {
  const raw = (value ?? "").trim();
  return (raw || fallback).replace(/\/+$/, "");
}

export const API_BASE_URL = normalizeBaseUrl(
  import.meta.env.VITE_API_BASE_URL,
  LOCAL_API_BASE_URL,
);

if (import.meta.env.PROD && API_BASE_URL === LOCAL_API_BASE_URL) {
  // A forgotten VITE_API_BASE_URL would make every production request fail
  // against localhost. Say it loudly instead of failing silently.
  console.warn(
    "[config] VITE_API_BASE_URL is not set. This build will call http://localhost:3000.",
  );
}
