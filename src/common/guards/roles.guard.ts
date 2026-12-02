import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Role } from '../types/enums';
import { ROLES_KEY } from '../decorators/roles.decorator';
import { isRoleAtLeast } from '../utils/role-hierarchy.util';

/**
 * `@Roles(X)` is a minimum: any role ranked at or above X passes, so
 * SUPER_ADMIN is accepted wherever ADMIN is.
 */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<Role[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (!requiredRoles || requiredRoles.length === 0) return true;

    const { user } = context.switchToHttp().getRequest();

    if (!user) {
      throw new UnauthorizedException();
    }

    return requiredRoles.some((minimum) => isRoleAtLeast(user.role, minimum));
  }
}
