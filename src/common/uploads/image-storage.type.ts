/**
 * Where uploaded images live. The local implementation writes to a Docker
 * volume; an S3/R2/Blob implementation can replace it without touching the
 * services or controllers that use it.
 */
export interface ImageStorage {
  /** Persists an already-normalized image and returns its storage key. */
  save(content: Buffer): Promise<string>;
  /** Best-effort removal; must not throw when the key is already gone. */
  remove(key: string): Promise<void>;
  /** Absolute URL the browser uses to load the image. */
  publicUrl(key: string): string;
}
