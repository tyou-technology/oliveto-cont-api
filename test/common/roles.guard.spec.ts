import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RolesGuard } from '@common/guards/roles.guard';
import { Role } from '@common/types/enums';

const contextFor = (user?: { role: Role }): ExecutionContext =>
  ({
    getHandler: () => undefined,
    getClass: () => undefined,
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
  }) as unknown as ExecutionContext;

describe('RolesGuard', () => {
  const reflector = { getAllAndOverride: jest.fn() } as unknown as Reflector;
  const guard = new RolesGuard(reflector);
  const requireRoles = (roles?: Role[]) =>
    (reflector.getAllAndOverride as jest.Mock).mockReturnValue(roles);

  it('allows any request when no role is required', () => {
    requireRoles(undefined);
    expect(guard.canActivate(contextFor())).toBe(true);
  });

  it.each([
    [Role.SUPER_ADMIN, true],
    [Role.ADMIN, true],
    [Role.EDITOR, false],
    [Role.USER, false],
  ])('@Roles(ADMIN) with %s → %s', (role, expected) => {
    requireRoles([Role.ADMIN]);
    expect(guard.canActivate(contextFor({ role }))).toBe(expected);
  });

  it('@Roles(SUPER_ADMIN) rejects ADMIN', () => {
    requireRoles([Role.SUPER_ADMIN]);
    expect(guard.canActivate(contextFor({ role: Role.ADMIN }))).toBe(false);
  });

  it('throws Unauthorized when a role is required and there is no user', () => {
    requireRoles([Role.ADMIN]);
    expect(() => guard.canActivate(contextFor())).toThrow(UnauthorizedException);
  });
});
