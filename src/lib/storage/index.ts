import { env } from "@/lib/env";
import type { StorageProvider } from "./storage.interface";
import { LocalStorage } from "./local.storage";

export type { StorageProvider } from "./storage.interface";

/**
 * Storage provider selector. Local disk today; add S3/R2 by branching on a
 * `STORAGE_DRIVER` env var and returning the appropriate provider.
 */
function createStorage(): StorageProvider {
  // Future: switch (env.STORAGE_DRIVER) { case "s3": return new S3Storage(...) }
  return new LocalStorage(env.STORAGE_DIR);
}

export const storage: StorageProvider = createStorage();

/** Build a stable, collision-resistant object key for a user's resume file. */
export function resumeObjectKey(userId: string, resumeId: string, fileName: string): string {
  const safeName = fileName.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-80);
  return `resumes/${userId}/${resumeId}-${safeName}`;
}
