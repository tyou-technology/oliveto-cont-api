import { Role } from '@common/types/enums';
import { isRoleAbove, isRoleAtLeast } from '@common/utils/role-hierarchy.util';
import { USER_ERROR_MESSAGES } from '@modules/users/constants/users.constants';
import { UserActionForbiddenException } from '@modules/users/exception/user-action-forbidden.exception';

/** Minimal shape needed to decide access: who acts and who is acted upon. */
export interface UserAccessSubject {
  id: string;
  role: Role;
}

/**
 * Rules for managing users (docs/plans/2026-12-02-usuarios-admin.md in the front repo):
 * - nobody manages (edits, changes the role of) a user ranked above them;
 * - nobody assigns a role ranked above their own;
 * - nobody changes their own role;
 * - passwords: SUPER_ADMIN changes any password; everyone else changes their
 *   own and those of users ranked strictly below them.
 */
export const userAccessPolicy = {
  canManage(actor: UserAccessSubject, target: UserAccessSubject): boolean {
    return isRoleAtLeast(actor.role, target.role);
  },

  canAssign(actor: UserAccessSubject, role: Role): boolean {
    return isRoleAtLeast(actor.role, role);
  },

  canChangePassword(actor: UserAccessSubject, target: UserAccessSubject): boolean {
    return (
      actor.id === target.id ||
      actor.role === Role.SUPER_ADMIN ||
      isRoleAbove(actor.role, target.role)
    );
  },

  assertCanManage(actor: UserAccessSubject, target: UserAccessSubject): void {
    if (!userAccessPolicy.canManage(actor, target)) {
      throw new UserActionForbiddenException(USER_ERROR_MESSAGES.CANNOT_MANAGE_HIGHER_ROLE);
    }
  },

  assertCanAssign(actor: UserAccessSubject, role: Role): void {
    if (!userAccessPolicy.canAssign(actor, role)) {
      throw new UserActionForbiddenException(USER_ERROR_MESSAGES.CANNOT_ASSIGN_HIGHER_ROLE);
    }
  },

  assertCanChangeRole(actor: UserAccessSubject, target: UserAccessSubject, role: Role): void {
    if (actor.id === target.id) {
      throw new UserActionForbiddenException(USER_ERROR_MESSAGES.ADMIN_CANNOT_CHANGE_OWN_ROLE);
    }
    userAccessPolicy.assertCanManage(actor, target);
    userAccessPolicy.assertCanAssign(actor, role);
  },

  assertCanChangePassword(actor: UserAccessSubject, target: UserAccessSubject): void {
    if (!userAccessPolicy.canChangePassword(actor, target)) {
      throw new UserActionForbiddenException(USER_ERROR_MESSAGES.CANNOT_CHANGE_PASSWORD);
    }
  },
};
