import { Role } from '@common/types/enums';

/** Higher rank = more privileges. SUPER_ADMIN inherits every ADMIN permission. */
export const ROLE_RANK: Readonly<Record<Role, number>> = {
  [Role.USER]: 0,
  [Role.EDITOR]: 1,
  [Role.ADMIN]: 2,
  [Role.SUPER_ADMIN]: 3,
};

export function isRoleAtLeast(role: Role, minimum: Role): boolean {
  return ROLE_RANK[role] >= ROLE_RANK[minimum];
}

export function isRoleAbove(role: Role, other: Role): boolean {
  return ROLE_RANK[role] > ROLE_RANK[other];
}
