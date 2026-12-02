import { Role } from '@common/types/enums';
import { userAccessPolicy } from '@modules/users/policy/user-access.policy';

const { SUPER_ADMIN, ADMIN, EDITOR, USER } = Role;
const actor = (role: Role) => ({ id: 'actor', role });
const target = (role: Role) => ({ id: 'target', role });

describe('userAccessPolicy', () => {
  it.each([
    [SUPER_ADMIN, SUPER_ADMIN, true],
    [SUPER_ADMIN, ADMIN, true],
    [ADMIN, SUPER_ADMIN, false],
    [ADMIN, ADMIN, true],
    [ADMIN, EDITOR, true],
    [EDITOR, ADMIN, false],
  ])('canManage: %s → %s = %s', (a, t, expected) => {
    expect(userAccessPolicy.canManage(actor(a), target(t))).toBe(expected);
  });

  it.each([
    [SUPER_ADMIN, SUPER_ADMIN, true],
    [ADMIN, SUPER_ADMIN, false],
    [ADMIN, ADMIN, true],
    [ADMIN, USER, true],
  ])('canAssign: %s assigns %s = %s', (a, role, expected) => {
    expect(userAccessPolicy.canAssign(actor(a), role)).toBe(expected);
  });

  it.each([
    [SUPER_ADMIN, SUPER_ADMIN, true],
    [SUPER_ADMIN, ADMIN, true],
    [SUPER_ADMIN, USER, true],
    [ADMIN, SUPER_ADMIN, false],
    [ADMIN, ADMIN, false],
    [ADMIN, EDITOR, true],
    [ADMIN, USER, true],
    [EDITOR, EDITOR, false],
  ])('canChangePassword: %s → %s = %s', (a, t, expected) => {
    expect(userAccessPolicy.canChangePassword(actor(a), target(t))).toBe(expected);
  });

  it('anyone can change their own password', () => {
    const self = { id: 'same', role: ADMIN };
    expect(userAccessPolicy.canChangePassword(self, self)).toBe(true);
  });

  it('nobody changes their own role, not even a SUPER_ADMIN', () => {
    const self = { id: 'same', role: SUPER_ADMIN };
    expect(() => userAccessPolicy.assertCanChangeRole(self, self, ADMIN)).toThrow();
  });
});
