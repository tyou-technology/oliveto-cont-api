import { TokenBlacklistService } from '@modules/auth/service/token-blacklist.service';
import { REFRESH_TOKEN_BLACKLIST } from '@modules/auth/constants/auth.constants';

describe('TokenBlacklistService', () => {
  const mockRedis = {
    set: jest.fn(),
    exists: jest.fn(),
  };
  let service: TokenBlacklistService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new TokenBlacklistService(mockRedis as never);
  });

  describe('revoke()', () => {
    it('should store the jti with the prefixed key and a TTL', async () => {
      await service.revoke('jti-1', 3600);

      expect(mockRedis.set).toHaveBeenCalledWith(
        `${REFRESH_TOKEN_BLACKLIST.KEY_PREFIX}jti-1`,
        REFRESH_TOKEN_BLACKLIST.REVOKED_FLAG,
        'EX',
        3600,
      );
    });

    it('should be a no-op when the TTL is zero or negative (already expired)', async () => {
      await service.revoke('jti-1', 0);
      await service.revoke('jti-1', -5);

      expect(mockRedis.set).not.toHaveBeenCalled();
    });
  });

  describe('isRevoked()', () => {
    it('should return true when the key exists', async () => {
      mockRedis.exists.mockResolvedValue(1);

      await expect(service.isRevoked('jti-1')).resolves.toBe(true);
      expect(mockRedis.exists).toHaveBeenCalledWith(`${REFRESH_TOKEN_BLACKLIST.KEY_PREFIX}jti-1`);
    });

    it('should return false when the key does not exist', async () => {
      mockRedis.exists.mockResolvedValue(0);

      await expect(service.isRevoked('jti-1')).resolves.toBe(false);
    });
  });
});
