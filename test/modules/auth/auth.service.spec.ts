import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import * as bcrypt from 'bcrypt';
import { Role } from '@common/types/enums';
import { UsersService } from '@modules/users/service/users.service';
import { AuthService } from '@modules/auth/auth.service';
import { TokenBlacklistService } from '@modules/auth/service/token-blacklist.service';
import { RegisterDto } from '@modules/auth/dto/register.dto';
import { LoginDto } from '@modules/auth/dto/login.dto';

// ── Fixtures ──────────────────────────────────────────────────────────────────

const mockUser = {
  id: 'cuid_1',
  email: 'john@example.com',
  name: 'John Doe',
  passwordHash: '$2b$10$hashedpassword',
  role: Role.USER,
  avatarUrl: null,
  createdAt: new Date('2026-01-01'),
  updatedAt: new Date('2026-01-01'),
};

const safeUser = (overrides: Record<string, unknown> = {}) => {
  const user: Record<string, unknown> = { ...mockUser, ...overrides };
  delete user.passwordHash;
  return user;
};

const tokenPair = {
  type: 'Bearer' as const,
  accessToken: 'signed.access.token',
  refreshToken: 'signed.refresh.token',
  expiresIn: '15m',
};

const dbError = () => new Error('Connection refused');

const mockUsersService = {
  findByEmail: jest.fn(),
  findById: jest.fn(),
  findSessionState: jest.fn(),
  create: jest.fn(),
};

const mockJwtService = {
  signAsync: jest.fn(),
  verifyAsync: jest.fn(),
};

const mockTokenBlacklist = {
  isRevoked: jest.fn().mockResolvedValue(false),
  revoke: jest.fn().mockResolvedValue(undefined),
};

const mockConfigService = {
  get: jest.fn((key: string) => {
    const config: Record<string, string> = {
      JWT_SECRET: 'test-access-secret-32chars-long!',
      JWT_EXPIRES_IN: '15m',
      JWT_REFRESH_SECRET: 'test-refresh-secret-32chars-long',
      JWT_REFRESH_EXPIRES_IN: '7d',
    };
    return config[key];
  }),
};

// ── Suite ─────────────────────────────────────────────────────────────────────

describe('AuthService', () => {
  let service: AuthService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: UsersService, useValue: mockUsersService },
        { provide: JwtService, useValue: mockJwtService },
        { provide: ConfigService, useValue: mockConfigService },
        { provide: TokenBlacklistService, useValue: mockTokenBlacklist },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
    jest.clearAllMocks();
    mockTokenBlacklist.isRevoked.mockResolvedValue(false);
    mockTokenBlacklist.revoke.mockResolvedValue(undefined);
  });

  // ── register ────────────────────────────────────────────────────────────────

  describe('register()', () => {
    const registerDto: RegisterDto = {
      name: 'Jane Doe',
      email: 'jane@example.com',
      password: 'password123',
    };

    it('should create the user via UsersService and return it', async () => {
      const created = safeUser({
        id: 'cuid_2',
        email: registerDto.email,
        name: registerDto.name,
      });
      mockUsersService.create.mockResolvedValue(created);

      const result = await service.register(registerDto);

      expect(mockUsersService.create).toHaveBeenCalledWith(
        expect.objectContaining({
          email: registerDto.email,
          name: registerDto.name,
          password: registerDto.password,
        }),
      );
      expect(result).toEqual(created);
    });

    it('should not issue any tokens or session on registration', async () => {
      mockUsersService.create.mockResolvedValue(safeUser({ id: 'cuid_2' }));

      const result = await service.register(registerDto);

      expect(mockJwtService.signAsync).not.toHaveBeenCalled();
      expect(result).not.toHaveProperty('accessToken');
      expect(result).not.toHaveProperty('refreshToken');
    });

    it('should throw ConflictException when the email is already registered', async () => {
      mockUsersService.create.mockRejectedValue(new ConflictException('Email already exists'));

      await expect(service.register(registerDto)).rejects.toThrow(ConflictException);
    });

    it('should propagate unexpected errors from UsersService', async () => {
      mockUsersService.create.mockRejectedValue(dbError());

      await expect(service.register(registerDto)).rejects.toThrow('Connection refused');
    });
  });

  // ── validateUser ────────────────────────────────────────────────────────────

  describe('validateUser()', () => {
    it('should return the user (without passwordHash) when credentials are valid', async () => {
      const hash = await bcrypt.hash('correct-password', 10);
      const userWithHash = { ...mockUser, passwordHash: hash };
      mockUsersService.findByEmail.mockResolvedValue(userWithHash);

      const result = await service.validateUser('john@example.com', 'correct-password');

      expect(mockUsersService.findByEmail).toHaveBeenCalledWith('john@example.com');
      expect(result).toBeDefined();
      expect(result.id).toBe(mockUser.id);
      expect((result as any).passwordHash).toBeUndefined();
    });

    it('should throw UnauthorizedException when the email is not registered', async () => {
      mockUsersService.findByEmail.mockResolvedValue(null);

      await expect(service.validateUser('nobody@example.com', 'password')).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('should throw UnauthorizedException when the password is wrong', async () => {
      const hash = await bcrypt.hash('correct-password', 10);
      mockUsersService.findByEmail.mockResolvedValue({ ...mockUser, passwordHash: hash });

      await expect(service.validateUser('john@example.com', 'wrong-password')).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('should propagate unexpected database errors', async () => {
      mockUsersService.findByEmail.mockRejectedValue(dbError());

      await expect(service.validateUser('john@example.com', 'password')).rejects.toThrow(
        'Connection refused',
      );
    });
  });

  // ── login ───────────────────────────────────────────────────────────────────

  describe('login()', () => {
    const loginDto: LoginDto = {
      email: 'john@example.com',
      password: 'correct-password',
    };

    it('should validate credentials and return a token pair', async () => {
      const hash = await bcrypt.hash(loginDto.password, 10);
      mockUsersService.findByEmail.mockResolvedValue({ ...mockUser, passwordHash: hash });
      mockJwtService.signAsync
        .mockResolvedValueOnce(tokenPair.accessToken)
        .mockResolvedValueOnce(tokenPair.refreshToken);

      const result = await service.login(loginDto);

      expect(result).toHaveProperty('type', 'Bearer');
      expect(result).toHaveProperty('accessToken');
      expect(result).toHaveProperty('refreshToken');
      expect(result).toHaveProperty('expiresIn');
    });

    it('should throw UnauthorizedException when email does not exist', async () => {
      mockUsersService.findByEmail.mockResolvedValue(null);

      await expect(service.login(loginDto)).rejects.toThrow(UnauthorizedException);
    });

    it('should throw UnauthorizedException when password is wrong', async () => {
      const hash = await bcrypt.hash('other-password', 10);
      mockUsersService.findByEmail.mockResolvedValue({ ...mockUser, passwordHash: hash });

      await expect(service.login(loginDto)).rejects.toThrow(UnauthorizedException);
    });

    it('should not leak whether the email or password was wrong', async () => {
      // Both cases must produce the same UnauthorizedException to prevent enumeration
      mockUsersService.findByEmail.mockResolvedValue(null);
      const errNoEmail = await service.login(loginDto).catch((e) => e);

      const hash = await bcrypt.hash('other-password', 10);
      mockUsersService.findByEmail.mockResolvedValue({ ...mockUser, passwordHash: hash });
      const errBadPwd = await service.login(loginDto).catch((e) => e);

      expect(errNoEmail).toBeInstanceOf(UnauthorizedException);
      expect(errBadPwd).toBeInstanceOf(UnauthorizedException);
      expect(errNoEmail.message).toBe(errBadPwd.message);
    });

    it('should include the user role in the access token payload', async () => {
      const hash = await bcrypt.hash(loginDto.password, 10);
      const adminUser = { ...mockUser, role: Role.ADMIN, passwordHash: hash };
      mockUsersService.findByEmail.mockResolvedValue(adminUser);
      mockJwtService.signAsync
        .mockResolvedValueOnce(tokenPair.accessToken)
        .mockResolvedValueOnce(tokenPair.refreshToken);

      await service.login(loginDto);

      // First signAsync call is the access token
      expect(mockJwtService.signAsync).toHaveBeenNthCalledWith(
        1,
        expect.objectContaining({ role: Role.ADMIN }),
        expect.any(Object),
      );
    });

    it('should propagate unexpected errors', async () => {
      mockUsersService.findByEmail.mockRejectedValue(dbError());

      await expect(service.login(loginDto)).rejects.toThrow('Connection refused');
    });
  });

  // ── refresh ─────────────────────────────────────────────────────────────────

  describe('refresh()', () => {
    const refreshToken = 'valid.refresh.token';
    const futureExp = Math.floor(Date.now() / 1000) + 7 * 24 * 60 * 60;
    const issuedAt = Math.floor(Date.now() / 1000) - 60;
    const validRefreshPayload = { sub: mockUser.id, jti: 'jti-1', iat: issuedAt, exp: futureExp };
    const sessionState = (overrides: Record<string, unknown> = {}) => ({
      id: mockUser.id,
      email: mockUser.email,
      role: mockUser.role,
      passwordChangedAt: null,
      ...overrides,
    });

    it('should verify the refresh token, refetch the user and return a new token pair', async () => {
      mockJwtService.verifyAsync.mockResolvedValue(validRefreshPayload);
      mockUsersService.findSessionState.mockResolvedValue(sessionState());
      mockJwtService.signAsync
        .mockResolvedValueOnce('new.access.token')
        .mockResolvedValueOnce('new.refresh.token');

      const result = await service.refresh(refreshToken);

      expect(mockJwtService.verifyAsync).toHaveBeenCalledWith(
        refreshToken,
        expect.objectContaining({ secret: 'test-refresh-secret-32chars-long' }),
      );
      expect(mockUsersService.findSessionState).toHaveBeenCalledWith(mockUser.id);
      expect(result).toHaveProperty('type', 'Bearer');
      expect(result).toHaveProperty('accessToken', 'new.access.token');
      expect(result).toHaveProperty('refreshToken', 'new.refresh.token');
      expect(result).toHaveProperty('expiresIn');
    });

    it('should sign the new access token with the freshly fetched user role', async () => {
      mockJwtService.verifyAsync.mockResolvedValue(validRefreshPayload);
      mockUsersService.findSessionState.mockResolvedValue(sessionState({ role: Role.EDITOR }));
      mockJwtService.signAsync
        .mockResolvedValueOnce('new.access.token')
        .mockResolvedValueOnce('new.refresh.token');

      await service.refresh(refreshToken);

      expect(mockJwtService.signAsync).toHaveBeenNthCalledWith(
        1,
        expect.objectContaining({
          sub: mockUser.id,
          email: mockUser.email,
          role: Role.EDITOR,
        }),
        expect.objectContaining({ secret: 'test-access-secret-32chars-long!' }),
      );
    });

    it('should throw UnauthorizedException when the refresh token is expired', async () => {
      mockJwtService.verifyAsync.mockRejectedValue(new Error('jwt expired'));

      await expect(service.refresh(refreshToken)).rejects.toThrow(UnauthorizedException);
    });

    it('should throw UnauthorizedException when the refresh token signature is invalid', async () => {
      mockJwtService.verifyAsync.mockRejectedValue(new Error('invalid signature'));

      await expect(service.refresh(refreshToken)).rejects.toThrow(UnauthorizedException);
    });

    it('should throw UnauthorizedException when the refresh token is malformed', async () => {
      mockJwtService.verifyAsync.mockRejectedValue(new Error('jwt malformed'));

      await expect(service.refresh('garbage')).rejects.toThrow(UnauthorizedException);
    });

    it('should reject a refresh token whose jti has been revoked (replay/rotation)', async () => {
      mockJwtService.verifyAsync.mockResolvedValue(validRefreshPayload);
      mockTokenBlacklist.isRevoked.mockResolvedValue(true);

      await expect(service.refresh(refreshToken)).rejects.toThrow(UnauthorizedException);
      expect(mockUsersService.findSessionState).not.toHaveBeenCalled();
    });

    it('should revoke the old refresh token jti on rotation', async () => {
      mockJwtService.verifyAsync.mockResolvedValue(validRefreshPayload);
      mockUsersService.findSessionState.mockResolvedValue(sessionState());
      mockJwtService.signAsync
        .mockResolvedValueOnce('new.access.token')
        .mockResolvedValueOnce('new.refresh.token');

      await service.refresh(refreshToken);

      expect(mockTokenBlacklist.revoke).toHaveBeenCalledWith('jti-1', expect.any(Number));
    });

    it('should reject a refresh token issued before the last password change', async () => {
      mockJwtService.verifyAsync.mockResolvedValue(validRefreshPayload);
      mockUsersService.findSessionState.mockResolvedValue(
        sessionState({ passwordChangedAt: new Date((issuedAt + 30) * 1000) }),
      );

      await expect(service.refresh(refreshToken)).rejects.toThrow(UnauthorizedException);
      expect(mockTokenBlacklist.revoke).not.toHaveBeenCalled();
    });

    it('should accept a refresh token issued after the last password change', async () => {
      mockJwtService.verifyAsync.mockResolvedValue(validRefreshPayload);
      mockUsersService.findSessionState.mockResolvedValue(
        sessionState({ passwordChangedAt: new Date((issuedAt - 30) * 1000) }),
      );
      mockJwtService.signAsync
        .mockResolvedValueOnce('new.access.token')
        .mockResolvedValueOnce('new.refresh.token');

      await expect(service.refresh(refreshToken)).resolves.toHaveProperty(
        'accessToken',
        'new.access.token',
      );
    });
  });

  // ── logout ──────────────────────────────────────────────────────────────────

  describe('logout()', () => {
    const refreshToken = 'valid.refresh.token';

    it('should verify the token and revoke its jti when valid', async () => {
      const exp = Math.floor(Date.now() / 1000) + 1000;
      mockJwtService.verifyAsync.mockResolvedValue({ sub: mockUser.id, jti: 'jti-9', iat: 0, exp });

      await expect(service.logout(refreshToken)).resolves.toBeUndefined();

      expect(mockJwtService.verifyAsync).toHaveBeenCalledWith(
        refreshToken,
        expect.objectContaining({ secret: 'test-refresh-secret-32chars-long' }),
      );
      expect(mockTokenBlacklist.revoke).toHaveBeenCalledWith('jti-9', expect.any(Number));
    });

    it('should swallow an invalid token error and not throw', async () => {
      mockJwtService.verifyAsync.mockRejectedValue(new Error('invalid signature'));

      await expect(service.logout(refreshToken)).resolves.toBeUndefined();
    });

    it('should swallow an expired token error and not throw', async () => {
      mockJwtService.verifyAsync.mockRejectedValue(new Error('jwt expired'));

      await expect(service.logout(refreshToken)).resolves.toBeUndefined();
    });
  });
});
