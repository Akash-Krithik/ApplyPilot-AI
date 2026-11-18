import { promises as fs } from "node:fs";
import path from "node:path";
import type { StorageProvider } from "./storage.interface";

/**
 * Local-disk storage provider (development).
 *
 * Files live under `baseDir` (default `.uploads`, gitignored). `key` is treated
 * as a relative path; we guard against traversal so a malicious key can't escape
 * the base directory. Not for production — use S3/R2 there.
 */
export class LocalStorage implements StorageProvider {
  readonly name = "local";

  constructor(private readonly baseDir: string) {}

  private resolve(key: string): string {
    const full = path.resolve(this.baseDir, key);
    const base = path.resolve(this.baseDir);
    if (full !== base && !full.startsWith(base + path.sep)) {
      throw new Error("Invalid storage key (path traversal)");
    }
    return full;
  }

  async put(key: string, data: Buffer): Promise<{ ref: string }> {
    const full = this.resolve(key);
    await fs.mkdir(path.dirname(full), { recursive: true });
    await fs.writeFile(full, data);
    // Ref is the key itself; a download route resolves it back through get().
    return { ref: `local://${key}` };
  }

  async get(key: string): Promise<Buffer | null> {
    try {
      return await fs.readFile(this.resolve(key));
    } catch {
      return null;
    }
  }

  async remove(key: string): Promise<void> {
    try {
      await fs.unlink(this.resolve(key));
    } catch {
      // best-effort
    }
  }
}
