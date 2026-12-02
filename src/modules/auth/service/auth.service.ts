import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { randomUUID } from 'crypto';
import * as bcrypt from 'bcrypt';
import { AUTH_ERROR_MESSAGES, JWT_ALGORITHM } from '@modules/auth/constants/auth.constants';
import { RegisterDto } from '@modules/auth/dto/register.dto';
import { LoginDto } from '@modules/auth/dto/login.dto';
import { TokenPair } from '@modules/auth/types/token-pair.type';
import { JwtRawPayload } from '@modules/auth/types/jwt-raw-payload.type';
import { RefreshTokenPayload } from '@modules/auth/types/refresh-token-payload.type';
import { JwtPayload } from '@common/types/jwt-payload.type';
import { UserEntity } from '@modules/users/entity/user.entity';
import { UsersService } from '@modules/users/service/users.service';
import { TokenBlacklistService } from '@modules/auth/service/token-blacklist.service';

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly tokenBlacklist: TokenBlacklistService,
  ) {}

  // Provisionamento administrativo: cria o usuário sem emitir tokens nem sessão
  // ao chamador (um ADMIN). O novo usuário autentica depois via /auth/login.
  async register(dto: RegisterDto): Promise<UserEntity> {
    return this.usersService.create(dto);
  }

  async validateUser(email: string, password: string): Promise<JwtPayload> {
    const user = await this.usersService.findByEmail(email);

    if (!user) {
      throw new UnauthorizedException(AUTH_ERROR_MESSAGES.INVALID_CREDENTIALS);
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      throw new UnauthorizedException(AUTH_ERROR_MESSAGES.INVALID_CREDENTIALS);
    }

    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { passwordHash, ...safeUser } = user;
    return safeUser;
  }

  async login(dto: LoginDto): Promise<TokenPair> {
    const user = await this.validateUser(dto.email, dto.password);
    return this.issueTokenPair(user);
  }

  async refresh(refreshToken: string): Promise<TokenPair> {
    const payload = await this.verifyRefreshToken(refreshToken);

    if (await this.tokenBlacklist.isRevoked(payload.jti)) {
      throw new UnauthorizedException(AUTH_ERROR_MESSAGES.INVALID_REFRESH_TOKEN);
    }

    const user = await this.usersService.findSessionState(payload.sub);

    // A password change ends every session opened before it.
    if (this.issuedBeforePasswordChange(payload.iat, user.passwordChangedAt)) {
      throw new UnauthorizedException(AUTH_ERROR_MESSAGES.INVALID_REFRESH_TOKEN);
    }

    // Rotação: o token recém-usado é revogado para impedir replay.
    await this.tokenBlacklist.revoke(payload.jti, this.remainingTtlSeconds(payload.exp));

    return this.issueTokenPair({ id: user.id, email: user.email, role: user.role });
  }

  async logout(refreshToken: string): Promise<void> {
    try {
      const payload = await this.verifyRefreshToken(refreshToken);
      await this.tokenBlacklist.revoke(payload.jti, this.remainingTtlSeconds(payload.exp));
    } catch {
      // Token expired/invalid — cookie is cleared by the controller regardless.
    }
  }

  private async verifyRefreshToken(refreshToken: string): Promise<RefreshTokenPayload> {
    try {
      return await this.jwtService.verifyAsync<RefreshTokenPayload>(refreshToken, {
        secret: this.configService.get<string>('JWT_REFRESH_SECRET'),
        algorithms: [JWT_ALGORITHM],
      });
    } catch {
      throw new UnauthorizedException(AUTH_ERROR_MESSAGES.INVALID_REFRESH_TOKEN);
    }
  }

  private issuedBeforePasswordChange(iatSeconds: number, changedAt: Date | null): boolean {
    if (!changedAt) return false;
    return iatSeconds < Math.floor(changedAt.getTime() / 1000);
  }

  private remainingTtlSeconds(exp: number): number {
    return exp - Math.floor(Date.now() / 1000);
  }

  private async issueTokenPair(user: JwtPayload): Promise<TokenPair> {
    const accessPayload: JwtRawPayload = { sub: user.id, email: user.email, role: user.role };
    const refreshPayload = { sub: user.id, jti: randomUUID() };

    const [accessToken, refreshToken] = await Promise.all([
      this.jwtService.signAsync(accessPayload, {
        secret: this.configService.get<string>('JWT_SECRET'),
        expiresIn: this.configService.get<string>('JWT_EXPIRES_IN'),
        algorithm: JWT_ALGORITHM,
      }),
      this.jwtService.signAsync(refreshPayload, {
        secret: this.configService.get<string>('JWT_REFRESH_SECRET'),
        expiresIn: this.configService.get<string>('JWT_REFRESH_EXPIRES_IN'),
        algorithm: JWT_ALGORITHM,
      }),
    ]);

    return {
      type: 'Bearer',
      accessToken,
      refreshToken,
      expiresIn: this.configService.get<string>('JWT_EXPIRES_IN') ?? '15m',
    };
  }
}
