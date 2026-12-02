import { Inject, Injectable } from '@nestjs/common';
import { Redis } from 'ioredis';
import { REDIS_CLIENT, REFRESH_TOKEN_BLACKLIST } from '@modules/auth/constants/auth.constants';

/**
 * Revoga refresh tokens por `jti`. Usado para rotação (o token antigo é
 * invalidado ao emitir um novo par) e para logout. A chave expira junto com o
 * próprio token, então o blacklist não cresce indefinidamente.
 */
@Injectable()
export class TokenBlacklistService {
  constructor(@Inject(REDIS_CLIENT) private readonly redis: Redis) {}

  async revoke(jti: string, ttlSeconds: number): Promise<void> {
    if (ttlSeconds <= 0) return;
    await this.redis.set(this.key(jti), REFRESH_TOKEN_BLACKLIST.REVOKED_FLAG, 'EX', ttlSeconds);
  }

  async isRevoked(jti: string): Promise<boolean> {
    const exists = await this.redis.exists(this.key(jti));
    return exists === 1;
  }

  private key(jti: string): string {
    return `${REFRESH_TOKEN_BLACKLIST.KEY_PREFIX}${jti}`;
  }
}
