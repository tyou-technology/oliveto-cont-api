import { HealthController } from '@modules/health/health.controller';

describe('HealthController', () => {
  const controller = new HealthController();

  it('check_returnsStatusOk', () => {
    expect(controller.check()).toEqual({ status: 'ok' });
  });
});
