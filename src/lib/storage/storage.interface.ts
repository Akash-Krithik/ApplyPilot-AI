/**
 * Object storage contract.
 *
 * Resumes' original files are stored via a provider implementing this
 * interface. Local disk in dev; swap for S3/R2 in production by adding a new
 * provider — no call-site changes.
 */
export interface StorageProvider {
  readonly name: string;

  /** Store bytes under `key`; returns a reference (URL or key) to persist. */
  put(key: string, data: Buffer, contentType: string): Promise<{ ref: string }>;

  /** Retrieve previously-stored bytes, or null if missing. */
  get(key: string): Promise<Buffer | null>;

  /** Delete an object (best-effort). */
  remove(key: string): Promise<void>;
}
