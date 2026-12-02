import { Role } from '@common/types/enums';

export interface CreateUserData {
  name: string;
  email: string;
  passwordHash: string;
  /** Legacy external URL (public registration only). */
  avatarUrl?: string;
  avatarKey?: string;
  role?: Role;
}

export interface UpdateUserData {
  name?: string;
  email?: string;
  /** Only ever cleared: uploads replace the legacy external URL. */
  avatarUrl?: null;
  avatarKey?: string | null;
  passwordHash?: string;
  passwordChangedAt?: Date;
}
