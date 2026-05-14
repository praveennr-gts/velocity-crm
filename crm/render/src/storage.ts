/**
 * Storage abstraction — uploads rendered MP4s somewhere browsers can
 * fetch them. Two implementations:
 *
 *   • LocalStorage — writes to a bind-mounted volume that the existing
 *     velocity-frontend nginx serves. URL form:
 *       http://localhost:8000/renders/{postId}-{ts}.mp4
 *     Used for dev + when R2 isn't configured. No external deps.
 *
 *   • R2Storage — uploads to a Cloudflare R2 bucket via the S3-compatible
 *     API. Returns either a signed URL (private bucket) or a public
 *     URL (public bucket). Used in production for cost-free egress.
 *
 * Choice is driven by env var STORAGE_BACKEND=local|r2 (default local).
 * Both implementations satisfy the same Storage interface, so the
 * worker doesn't care which is active. Add a new backend (S3, GCS,
 * whatever) by implementing the interface and registering in pickBackend().
 */

import path from 'node:path';
import { promises as fs } from 'node:fs';

export interface UploadResult {
  /** Browser-fetchable URL for the MP4. May be signed (expires) or public. */
  url: string;
  /** Optional ISO timestamp when the URL stops working. Local backend
   *  returns undefined (no expiry). */
  expiresAt?: string;
}

export interface Storage {
  /**
   * Upload a local file to the backing store, return a public URL.
   * @param localPath  absolute path to MP4 on the worker's filesystem
   * @param key        storage key (object name) — usually `${postId}.mp4`
   */
  upload(localPath: string, key: string): Promise<UploadResult>;
}

// ── Local backend ─────────────────────────────────────────────────────
//
// Writes the file to LOCAL_STORAGE_DIR (default `/storage/local`, bind-
// mounted to `crm/renders/` on the host). The velocity-frontend nginx
// already serves the `crm/` folder, so anything under `crm/renders/`
// is reachable at `${PUBLIC_BASE_URL}/renders/${file}`. No additional
// nginx config needed.
//
// PUBLIC_BASE_URL is the URL agents use to hit the frontend — typically
// http://localhost:8000 in dev. The worker doesn't host its own HTTP;
// it just stages files where the frontend can pick them up.

class LocalStorage implements Storage {
  constructor(
    private readonly storageDir: string,
    private readonly publicBaseUrl: string,
    private readonly publicPathPrefix: string,
  ) {}

  async upload(localPath: string, key: string): Promise<UploadResult> {
    // Ensure target dir exists; first-render-after-volume-mount race
    // would otherwise blow up here.
    await fs.mkdir(this.storageDir, { recursive: true });
    const destPath = path.join(this.storageDir, key);
    // Copy then unlink so we don't lose the file if the dest is on a
    // different mount than the source. rename() would fail in that case.
    await fs.copyFile(localPath, destPath);
    try { await fs.unlink(localPath); } catch { /* best-effort */ }
    const base = this.publicBaseUrl.replace(/\/$/, '');
    const prefix = this.publicPathPrefix.replace(/^\/|\/$/g, '');
    return {
      url: `${base}/${prefix}/${key}`,
    };
  }
}

// ── R2 backend (placeholder until credentials are wired) ─────────────
//
// Cloudflare R2 is S3-compatible. AWS SDK v3 works against it with an
// account-id-derived endpoint. Once you have:
//   • R2_ACCOUNT_ID
//   • R2_ACCESS_KEY_ID
//   • R2_SECRET_ACCESS_KEY
//   • R2_BUCKET
//   • R2_PUBLIC_BASE_URL (your custom domain or r2.dev URL)
// drop them on the worker container and STORAGE_BACKEND=r2 to enable.
//
// The skeleton below uploads to R2 and returns the public URL. For
// PRIVATE buckets, swap PutObjectCommand for the signed-URL flow via
// @aws-sdk/s3-request-presigner.

class R2Storage implements Storage {
  // We import @aws-sdk lazily so the local backend doesn't have to
  // pay the bundle / install cost when R2 isn't configured.
  async upload(localPath: string, key: string): Promise<UploadResult> {
    const accountId = requireEnv('R2_ACCOUNT_ID');
    const accessKeyId = requireEnv('R2_ACCESS_KEY_ID');
    const secretAccessKey = requireEnv('R2_SECRET_ACCESS_KEY');
    const bucket = requireEnv('R2_BUCKET');
    const publicBase = requireEnv('R2_PUBLIC_BASE_URL').replace(/\/$/, '');

    const { S3Client, PutObjectCommand } = await import('@aws-sdk/client-s3');
    const client = new S3Client({
      region: 'auto',
      endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
      credentials: { accessKeyId, secretAccessKey },
    });

    const Body = await fs.readFile(localPath);
    await client.send(new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body,
      ContentType: 'video/mp4',
    }));
    try { await fs.unlink(localPath); } catch { /* best-effort */ }

    return { url: `${publicBase}/${key}` };
  }
}

function requireEnv(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Storage: required env var ${name} is not set`);
  return v;
}

// ── Backend picker ────────────────────────────────────────────────────

export function pickBackend(): Storage {
  const backend = (process.env.STORAGE_BACKEND ?? 'local').toLowerCase();
  if (backend === 'r2') return new R2Storage();
  if (backend === 'local') {
    return new LocalStorage(
      process.env.LOCAL_STORAGE_DIR ?? '/storage/local',
      process.env.PUBLIC_BASE_URL ?? 'http://localhost:8000',
      process.env.PUBLIC_STORAGE_PREFIX ?? 'renders',
    );
  }
  throw new Error(`Storage: unknown backend "${backend}" (expected "local" or "r2")`);
}
