import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CsrfOriginGuard } from '@common/guards/csrf-origin.guard';

const config = (corsOrigin: string): ConfigService =>
  ({ get: () => corsOrigin }) as unknown as ConfigService;

const context = (headers: Record<string, string>): ExecutionContext =>
  ({
    switchToHttp: () => ({ getRequest: () => ({ headers }) }),
  }) as unknown as ExecutionContext;

describe('CsrfOriginGuard', () => {
  const guard = new CsrfOriginGuard(config('https://app.oliveto.com,https://admin.oliveto.com'));

  it('should allow requests with no Origin or Referer (non-browser clients)', () => {
    expect(guard.canActivate(context({}))).toBe(true);
  });

  it('should allow an Origin in the allowlist', () => {
    expect(guard.canActivate(context({ origin: 'https://app.oliveto.com' }))).toBe(true);
  });

  it('should reject an Origin not in the allowlist', () => {
    expect(() => guard.canActivate(context({ origin: 'https://evil.com' }))).toThrow(
      ForbiddenException,
    );
  });

  it('should fall back to the Referer origin when Origin is absent', () => {
    expect(guard.canActivate(context({ referer: 'https://admin.oliveto.com/login' }))).toBe(true);
    expect(() => guard.canActivate(context({ referer: 'https://evil.com/x' }))).toThrow(
      ForbiddenException,
    );
  });
});
