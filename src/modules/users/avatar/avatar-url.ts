import { ImageStorage } from '@common/uploads/image-storage.type';

export interface AvatarColumns {
  avatarKey?: string | null;
  avatarUrl?: string | null;
}

/** Uploaded avatar first; a legacy external URL only when nothing was uploaded. */
export function resolveAvatarUrl(storage: ImageStorage, columns: AvatarColumns): string | null {
  if (columns.avatarKey) return storage.publicUrl(columns.avatarKey);
  return columns.avatarUrl ?? null;
}

/** Replaces the storage columns of a DB row with the public `avatarUrl`. */
export function withAvatarUrl<T extends AvatarColumns>(
  storage: ImageStorage,
  row: T,
): Omit<T, 'avatarKey'> & { avatarUrl: string | null } {
  const { avatarKey: _key, ...rest } = row;
  return { ...rest, avatarUrl: resolveAvatarUrl(storage, row) };
}
