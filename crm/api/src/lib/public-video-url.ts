/**
 * Resolve a rendered-video URL into one the social platforms can fetch.
 *
 * Render workers write MP4s to:
 *   • dev:  http://localhost:8000/renders/...  (or http://frontend/...
 *           when running inside docker), served by the frontend nginx
 *   • prod: https://r2.../renders/... (Cloudflare R2 public bucket)
 *
 * Meta + LinkedIn + TikTok publishers all require a URL their backend
 * servers can reach. In dev that means an ngrok / cloudflared tunnel —
 * configured via PUBLIC_VIDEO_BASE_URL. In prod the R2 URL is already
 * public, so the rewrite is a no-op.
 *
 * Behavior:
 *   1. If PUBLIC_VIDEO_BASE_URL is unset → pass through (caller
 *      decides whether to bail out; we just don't have a host to use).
 *   2. If the rendered URL's host is already public (anything other
 *      than localhost / 127.* / docker-internal) → pass through, since
 *      a CDN URL doesn't need rewriting.
 *   3. Otherwise → rewrite protocol + hostname + port to PUBLIC_VIDEO_BASE_URL,
 *      preserving path, query, hash so the same MP4 is fetched, just
 *      from the public side.
 */
export function resolvePublicVideoUrl(renderedVideoUrl: string): string {
  const publicBase = process.env.PUBLIC_VIDEO_BASE_URL;
  if (!publicBase) return renderedVideoUrl;

  try {
    const renderedUrl = new URL(renderedVideoUrl);
    const isLocal = (
      renderedUrl.hostname === 'localhost'
      || renderedUrl.hostname === '127.0.0.1'
      || renderedUrl.hostname === 'frontend'
      || renderedUrl.hostname === 'host.docker.internal'
    );
    if (!isLocal) return renderedVideoUrl;

    const baseUrl = new URL(publicBase);
    renderedUrl.protocol = baseUrl.protocol;
    renderedUrl.hostname = baseUrl.hostname;
    renderedUrl.port     = baseUrl.port;
    return renderedUrl.toString();
  } catch {
    return renderedVideoUrl;
  }
}
