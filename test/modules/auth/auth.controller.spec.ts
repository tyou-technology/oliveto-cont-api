import { UnauthorizedException, ConflictException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import { Request, Response } from 'express';
import { AuthController } from '@modules/auth/auth.controller';
import { AuthService } from '@modules/auth/auth.service';
import { REFRESH_TOKEN_COOKIE } from '@modules/auth/constants/auth.constants';
import { RegisterDto } from '@modules/auth/dto/register.dto';
import { LoginDto } from '@modules/auth/dto/login.dto';
import { Role } from '@common/types/enums';

// ── Fixtures ──────────────────────────────────────────────────────────────────

const tokenPair = {
  type: 'Bearer' as const,
  accessToken: 'signed.access.token',
  refreshToken: 'signed.refresh.token',
  expiresIn: '15m',
};

const accessResponse = {
  type: tokenPair.type,
  accessToken: tokenPair.accessToken,
  expiresIn: tokenPair.expiresIn,
};

const mockCurrentUser = {
  id: 'cuid_1',
  email: 'john@example.com',
  role: Role.USER,
};

const mockAuthService = {
  register: jest.fn(),
  login: jest.fn(),
  refresh: jest.fn(),
  logout: jest.fn(),
};

const mockResponse = () => ({ cookie: jest.fn(), clearCookie: jest.fn() }) as unknown as Response;

const mockRequest = (cookies: Record<string, string> = {}) => ({ cookies }) as unknown as Request;

// ── Suite ─────────────────────────────────────────────────────────────────────

describe('AuthController', () => {
  let controller: AuthController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [
        { provide: AuthService, useValue: mockAuthService },
        { provide: ConfigService, useValue: { get: () => '' } },
      ],
    }).compile();

    controller = module.get<AuthController>(AuthController);
    jest.clearAllMocks();
  });

  // ── POST /auth/register ─────────────────────────────────────────────────────

  describe('register()', () => {
    const registerDto: RegisterDto = {
      name: 'Jane Doe',
      email: 'jane@example.com',
      password: 'password123',
    };

    const createdUser = {
      id: 'cuid_2',
      email: registerDto.email,
      name: registerDto.name,
      role: Role.USER,
    };

    it('should provision the user via AuthService.register and return it with _links', async () => {
      mockAuthService.register.mockResolvedValue(createdUser);

      const result = await controller.register(registerDto, mockRequest());

      expect(mockAuthService.register).toHaveBeenCalledWith(registerDto);
      expect(result.data).toEqual(createdUser);
      expect(result._links.self).toBeDefined();
    });

    it('should not set a cookie or return any token on registration', async () => {
      mockAuthService.register.mockResolvedValue(createdUser);
      const res = mockResponse();

      const result = await controller.register(registerDto, mockRequest());

      expect(res.cookie).not.toHaveBeenCalled();
      expect(result).not.toHaveProperty('accessToken');
      expect(result).not.toHaveProperty('refreshToken');
    });

    it('should propagate ConflictException when email is taken', async () => {
      mockAuthService.register.mockRejectedValue(new ConflictException('Email already exists'));

      await expect(controller.register(registerDto, mockRequest())).rejects.toThrow(
        ConflictException,
      );
    });
  });

  // ── POST /auth/login ────────────────────────────────────────────────────────

  describe('login()', () => {
    const loginDto: LoginDto = {
      email: 'john@example.com',
      password: 'correct-password',
    };

    it('should delegate to AuthService.login, set the cookie and return the access token', async () => {
      mockAuthService.login.mockResolvedValue(tokenPair);
      const res = mockResponse();

      const result = await controller.login(loginDto, res, mockRequest());

      expect(mockAuthService.login).toHaveBeenCalledWith(loginDto);
      expect(res.cookie).toHaveBeenCalledWith(
        REFRESH_TOKEN_COOKIE,
        tokenPair.refreshToken,
        expect.objectContaining({ httpOnly: true }),
      );
      expect(result).toEqual(accessResponse);
    });

    it('should propagate UnauthorizedException for invalid credentials', async () => {
      mockAuthService.login.mockRejectedValue(new UnauthorizedException('Invalid credentials'));

      await expect(controller.login(loginDto, mockResponse(), mockRequest())).rejects.toThrow(
        UnauthorizedException,
      );
    });
  });

  // ── POST /auth/refresh ──────────────────────────────────────────────────────

  describe('refresh()', () => {
    const newTokens = {
      type: 'Bearer' as const,
      accessToken: 'new.access.token',
      refreshToken: 'new.refresh.token',
      expiresIn: '15m',
    };

    it('should read the cookie, delegate to AuthService.refresh and rotate the cookie', async () => {
      mockAuthService.refresh.mockResolvedValue(newTokens);
      const res = mockResponse();

      const result = await controller.refresh(
        mockRequest({ [REFRESH_TOKEN_COOKIE]: 'old.refresh.token' }),
        res,
      );

      expect(mockAuthService.refresh).toHaveBeenCalledWith('old.refresh.token');
      expect(res.cookie).toHaveBeenCalledWith(
        REFRESH_TOKEN_COOKIE,
        newTokens.refreshToken,
        expect.objectContaining({ httpOnly: true }),
      );
      expect(result).toEqual({
        type: newTokens.type,
        accessToken: newTokens.accessToken,
        expiresIn: newTokens.expiresIn,
      });
    });

    it('should throw UnauthorizedException when the refresh cookie is missing', async () => {
      await expect(controller.refresh(mockRequest(), mockResponse())).rejects.toThrow(
        UnauthorizedException,
      );
      expect(mockAuthService.refresh).not.toHaveBeenCalled();
    });

    it('should propagate UnauthorizedException for an invalid refresh token', async () => {
      mockAuthService.refresh.mockRejectedValue(new UnauthorizedException('Invalid refresh token'));

      await expect(
        controller.refresh(mockRequest({ [REFRESH_TOKEN_COOKIE]: 'bad' }), mockResponse()),
      ).rejects.toThrow(UnauthorizedException);
    });
  });

  // ── POST /auth/logout ───────────────────────────────────────────────────────

  describe('logout()', () => {
    it('should delegate to AuthService.logout, clear the cookie and return no content', async () => {
      mockAuthService.logout.mockResolvedValue(undefined);
      const res = mockResponse();

      const result = await controller.logout(
        mockRequest({ [REFRESH_TOKEN_COOKIE]: 'some.token' }),
        res,
        mockCurrentUser as never,
      );

      expect(mockAuthService.logout).toHaveBeenCalledWith('some.token');
      expect(res.clearCookie).toHaveBeenCalledWith(REFRESH_TOKEN_COOKIE, expect.any(Object));
      expect(result).toBeUndefined();
    });

    it('should clear the cookie even when no refresh cookie is present', async () => {
      const res = mockResponse();

      await controller.logout(mockRequest(), res, mockCurrentUser as never);

      expect(mockAuthService.logout).not.toHaveBeenCalled();
      expect(res.clearCookie).toHaveBeenCalledWith(REFRESH_TOKEN_COOKIE, expect.any(Object));
    });
  });
});
