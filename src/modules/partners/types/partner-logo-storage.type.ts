/**
 * Where partner logos live. The local implementation writes to a Docker
 * volume; an S3/R2/Blob implementation can replace it without touching the
 * service or controller.
 */
export interface PartnerLogoStorage {
  /** Persists an already-normalized image and returns its storage key. */
  save(content: Buffer): Promise<string>;
  /** Best-effort removal; must not throw when the key is already gone. */
  remove(key: string): Promise<void>;
  /** Absolute URL the browser uses to load the logo. */
  publicUrl(key: string): string;
}
