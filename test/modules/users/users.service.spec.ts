import { ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import * as bcrypt from 'bcrypt';
import * as sharp from 'sharp';
import { PaginationQueryRequest } from '@common/dto/pagination.dto';
import { Role } from '@common/types/enums';
import { CreateUserRequest } from '@modules/users/dto/create-user.request';
import { UpdateUserRequest, UpdateUserRoleRequest } from '@modules/users/dto/update-user.request';
import { UserAvatarService } from '@modules/users/avatar/user-avatar.service';
import { USER_AVATAR_STORAGE } from '@modules/users/constants/users.constants';
import { InvalidUserAvatarException } from '@modules/users/exception/invalid-user-avatar.exception';
import { UsersRepository } from '@modules/users/repository/users.repository';
import { UsersService } from '@modules/users/service/users.service';

// ── Fixtures ──────────────────────────────────────────────────────────────────

const mockUser = {
  id: 'cuid_1',
  email: 'john@example.com',
  name: 'John Doe',
  passwordHash: 'hashed_password',
  role: Role.USER,
  avatarUrl: null,
  createdAt: new Date('2026-01-01'),
  updatedAt: new Date('2026-01-01'),
};

// Safe user shape — what the repository returns (passwordHash stripped)
const safeUser = (overrides: Record<string, unknown> = {}) => {
  const user: Record<string, unknown> = { ...mockUser, ...overrides };
  delete user.passwordHash;
  return user;
};

const dbError = () => new Error('Connection refused');

const OLD_KEY = '11111111-1111-4111-8111-111111111111.webp';
const NEW_KEY = '22222222-2222-4222-8222-222222222222.webp';

const mockAvatarStorage = { save: jest.fn(), remove: jest.fn(), publicUrl: jest.fn() };

const pngUpload = async (): Promise<Express.Multer.File> => {
  const buffer = await sharp({
    create: { width: 300, height: 200, channels: 3, background: { r: 10, g: 120, b: 90 } },
  })
    .png()
    .toBuffer();
  return { buffer, size: buffer.length, mimetype: 'image/png' } as Express.Multer.File;
};

const svgUpload = (): Express.Multer.File => {
  const buffer = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"/>');
  return { buffer, size: buffer.length, mimetype: 'image/png' } as Express.Multer.File;
};

const mockUsersRepo = {
  findAvatarKey: jest.fn(),
  findByEmail: jest.fn(),
  findById: jest.fn(),
  create: jest.fn(),
  update: jest.fn(),
  updateRole: jest.fn(),
  findMany: jest.fn(),
};

// ── Suite ─────────────────────────────────────────────────────────────────────

describe('UsersService', () => {
  let service: UsersService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UsersService,
        UserAvatarService,
        { provide: UsersRepository, useValue: mockUsersRepo },
        { provide: USER_AVATAR_STORAGE, useValue: mockAvatarStorage },
        { provide: ConfigService, useValue: { get: () => undefined } },
      ],
    }).compile();

    service = module.get<UsersService>(UsersService);
    jest.clearAllMocks();
  });

  // ── findByEmail ─────────────────────────────────────────────────────────────

  describe('findByEmail()', () => {
    it('should return the user when the email exists', async () => {
      mockUsersRepo.findByEmail.mockResolvedValue(mockUser);

      const result = await service.findByEmail('john@example.com');

      expect(mockUsersRepo.findByEmail).toHaveBeenCalledWith('john@example.com');
      expect(result).toEqual(mockUser);
    });

    it('should return null when the email is not registered', async () => {
      mockUsersRepo.findByEmail.mockResolvedValue(null);

      const result = await service.findByEmail('nobody@example.com');

      expect(result).toBeNull();
    });

    it('should propagate unexpected database errors', async () => {
      mockUsersRepo.findByEmail.mockRejectedValue(dbError());

      await expect(service.findByEmail('john@example.com')).rejects.toThrow('Connection refused');
    });
  });

  // ── findById ────────────────────────────────────────────────────────────────

  describe('findById()', () => {
    it('should return the safe user (no passwordHash) when the id exists', async () => {
      mockUsersRepo.findById.mockResolvedValue(safeUser());

      const result = await service.findById('cuid_1');

      expect(mockUsersRepo.findById).toHaveBeenCalledWith('cuid_1');
      expect(result).toEqual(safeUser());
      expect((result as any).passwordHash).toBeUndefined();
    });

    it('should throw NotFoundException when the id does not exist', async () => {
      mockUsersRepo.findById.mockRejectedValue(new NotFoundException());

      await expect(service.findById('nonexistent')).rejects.toThrow(NotFoundException);
    });

    it('should propagate unexpected database errors', async () => {
      mockUsersRepo.findById.mockRejectedValue(dbError());

      await expect(service.findById('cuid_1')).rejects.toThrow('Connection refused');
    });
  });

  // ── create ──────────────────────────────────────────────────────────────────

  describe('create()', () => {
    const createDto: CreateUserRequest = {
      name: 'Jane Doe',
      email: 'jane@example.com',
      password: 'secret123',
    };

    it('should hash the password and never store plaintext', async () => {
      mockUsersRepo.create.mockResolvedValue(safeUser({ id: 'cuid_2', email: createDto.email }));

      await service.create(createDto);

      const callArg = mockUsersRepo.create.mock.calls[0][0];
      expect(callArg.passwordHash).toBeDefined();
      expect(callArg.passwordHash).not.toBe(createDto.password);
      expect(callArg.password).toBeUndefined();

      const isValid = await bcrypt.compare(createDto.password, callArg.passwordHash);
      expect(isValid).toBe(true);
    });

    it('should persist and return the created user', async () => {
      const created = safeUser({ id: 'cuid_2', email: createDto.email, name: createDto.name });
      mockUsersRepo.create.mockResolvedValue(created);

      const result = await service.create(createDto);

      expect(mockUsersRepo.create).toHaveBeenCalledTimes(1);
      expect(result).toEqual(created);
    });

    it('should pass name, email, and avatarUrl to the repository', async () => {
      const dtoWithAvatar: CreateUserRequest = {
        ...createDto,
        avatarUrl: 'https://example.com/avatar.png',
      };
      mockUsersRepo.create.mockResolvedValue(safeUser({ avatarUrl: dtoWithAvatar.avatarUrl }));

      await service.create(dtoWithAvatar);

      const callArg = mockUsersRepo.create.mock.calls[0][0];
      expect(callArg.name).toBe(createDto.name);
      expect(callArg.email).toBe(createDto.email);
      expect(callArg.avatarUrl).toBe('https://example.com/avatar.png');
    });

    it('should not expose passwordHash in the returned object', async () => {
      mockUsersRepo.create.mockResolvedValue(safeUser({ email: createDto.email }));

      const result = await service.create(createDto);

      expect((result as any).passwordHash).toBeUndefined();
    });

    it('should throw ConflictException when the email is already taken', async () => {
      mockUsersRepo.create.mockRejectedValue(new ConflictException('Email already exists'));

      await expect(service.create(createDto)).rejects.toThrow(ConflictException);
    });

    it('should propagate non-conflict database errors', async () => {
      mockUsersRepo.create.mockRejectedValue(dbError());

      await expect(service.create(createDto)).rejects.toThrow('Connection refused');
    });
  });

  // ── update ──────────────────────────────────────────────────────────────────

  describe('update()', () => {
    it('should update and return the user with the changed fields', async () => {
      const dto: UpdateUserRequest = { name: 'John Updated' };
      const updated = safeUser({ name: 'John Updated' });
      mockUsersRepo.update.mockResolvedValue(updated);

      const result = await service.update('cuid_1', dto);

      const [calledId] = mockUsersRepo.update.mock.calls[0];
      expect(calledId).toBe('cuid_1');
      expect(result).toEqual(updated);
    });

    it('should leave the photo alone when no file and no removeAvatar are sent', async () => {
      mockUsersRepo.update.mockResolvedValue(safeUser());

      await service.update('cuid_1', { name: 'John' });

      const [, calledData] = mockUsersRepo.update.mock.calls[0];
      expect(calledData).not.toHaveProperty('avatarKey');
      expect(mockAvatarStorage.save).not.toHaveBeenCalled();
      expect(mockAvatarStorage.remove).not.toHaveBeenCalled();
    });

    it('should store a new photo, clear the legacy URL and delete the old file after saving', async () => {
      mockUsersRepo.findAvatarKey.mockResolvedValue(OLD_KEY);
      mockAvatarStorage.save.mockResolvedValue(NEW_KEY);
      mockUsersRepo.update.mockResolvedValue(safeUser());

      await service.update('cuid_1', {}, await pngUpload());

      const [, calledData] = mockUsersRepo.update.mock.calls[0];
      expect(calledData).toMatchObject({ avatarKey: NEW_KEY, avatarUrl: null });
      expect(mockAvatarStorage.remove).toHaveBeenCalledWith(OLD_KEY);
      expect(mockAvatarStorage.remove).not.toHaveBeenCalledWith(NEW_KEY);
    });

    it('should normalize the photo to a 256x256 WebP before storing it', async () => {
      mockUsersRepo.findAvatarKey.mockResolvedValue(null);
      mockAvatarStorage.save.mockResolvedValue(NEW_KEY);
      mockUsersRepo.update.mockResolvedValue(safeUser());

      await service.update('cuid_1', {}, await pngUpload());

      const stored: Buffer = mockAvatarStorage.save.mock.calls[0][0];
      const meta = await sharp(stored).metadata();
      expect(meta).toMatchObject({ format: 'webp', width: 256, height: 256 });
      expect(meta.exif).toBeUndefined();
    });

    it('should remove the photo when removeAvatar is true', async () => {
      mockUsersRepo.findAvatarKey.mockResolvedValue(OLD_KEY);
      mockUsersRepo.update.mockResolvedValue(safeUser());

      await service.update('cuid_1', { removeAvatar: true });

      const [, calledData] = mockUsersRepo.update.mock.calls[0];
      expect(calledData).toMatchObject({ avatarKey: null, avatarUrl: null });
      expect(mockAvatarStorage.save).not.toHaveBeenCalled();
      expect(mockAvatarStorage.remove).toHaveBeenCalledWith(OLD_KEY);
    });

    it('should delete the new file and keep the old one when the DB write fails', async () => {
      mockUsersRepo.findAvatarKey.mockResolvedValue(OLD_KEY);
      mockAvatarStorage.save.mockResolvedValue(NEW_KEY);
      mockUsersRepo.update.mockRejectedValue(dbError());

      await expect(service.update('cuid_1', {}, await pngUpload())).rejects.toThrow(
        'Connection refused',
      );
      expect(mockAvatarStorage.remove).toHaveBeenCalledWith(NEW_KEY);
      expect(mockAvatarStorage.remove).not.toHaveBeenCalledWith(OLD_KEY);
    });

    it('should reject an SVG sent as PNG without storing or writing anything', async () => {
      mockUsersRepo.findAvatarKey.mockResolvedValue(OLD_KEY);

      await expect(service.update('cuid_1', {}, svgUpload())).rejects.toThrow(
        InvalidUserAvatarException,
      );
      expect(mockAvatarStorage.save).not.toHaveBeenCalled();
      expect(mockUsersRepo.update).not.toHaveBeenCalled();
    });

    it('should hash the new password and not store plaintext', async () => {
      const dto: UpdateUserRequest = { password: 'newpassword123' };
      mockUsersRepo.update.mockResolvedValue(safeUser());

      await service.update('cuid_1', dto);

      const [, calledData] = mockUsersRepo.update.mock.calls[0];
      expect(calledData.passwordHash).toBeDefined();
      expect(calledData.password).toBeUndefined();

      const isValid = await bcrypt.compare(dto.password!, calledData.passwordHash);
      expect(isValid).toBe(true);
    });

    it('should not include passwordHash in the update payload when no password is given', async () => {
      const dto: UpdateUserRequest = { name: 'No password change' };
      mockUsersRepo.update.mockResolvedValue(safeUser({ name: dto.name }));

      await service.update('cuid_1', dto);

      const [, calledData] = mockUsersRepo.update.mock.calls[0];
      expect(calledData.passwordHash).toBeUndefined();
    });

    it('should not expose passwordHash in the returned object', async () => {
      mockUsersRepo.update.mockResolvedValue(safeUser());

      const result = await service.update('cuid_1', { name: 'Test' });

      expect((result as any).passwordHash).toBeUndefined();
    });

    it('should throw NotFoundException when the user does not exist', async () => {
      mockUsersRepo.update.mockRejectedValue(new NotFoundException());

      await expect(service.update('nonexistent', { name: 'X' })).rejects.toThrow(NotFoundException);
    });

    it('should propagate non-404 database errors', async () => {
      mockUsersRepo.update.mockRejectedValue(dbError());

      await expect(service.update('cuid_1', { name: 'X' })).rejects.toThrow('Connection refused');
    });
  });

  // ── admin actions (policy enforced with the actor's stored role) ────────────

  const actorPayload = (id: string, role: Role) => ({ id, email: `${id}@x.com`, role });

  /** findById resolves the actor by id 'actor' and anything else as the target. */
  const givenActorAndTarget = (actorRole: Role, targetRole: Role, sameUser = false) => {
    const actor = safeUser({ id: 'actor', role: actorRole });
    const target = sameUser ? actor : safeUser({ id: 'target', role: targetRole });
    mockUsersRepo.findById.mockImplementation(async (id: string) =>
      id === 'actor' ? actor : target,
    );
  };

  describe('createByAdmin()', () => {
    const dto = {
      name: 'New User',
      email: 'new@example.com',
      password: 'password123',
      role: Role.EDITOR,
    };

    it('should create the user with the requested role and a hashed password', async () => {
      givenActorAndTarget(Role.ADMIN, Role.USER);
      mockUsersRepo.create.mockResolvedValue(safeUser({ role: Role.EDITOR }));

      await service.createByAdmin(actorPayload('actor', Role.ADMIN), dto);

      const data = mockUsersRepo.create.mock.calls[0][0];
      expect(data.role).toBe(Role.EDITOR);
      expect(await bcrypt.compare('password123', data.passwordHash)).toBe(true);
    });

    it('should store the photo and create the user with its key', async () => {
      givenActorAndTarget(Role.ADMIN, Role.USER);
      mockAvatarStorage.save.mockResolvedValue(NEW_KEY);
      mockUsersRepo.create.mockResolvedValue(safeUser());

      await service.createByAdmin(actorPayload('actor', Role.ADMIN), dto, await pngUpload());

      expect(mockUsersRepo.create.mock.calls[0][0].avatarKey).toBe(NEW_KEY);
    });

    it('should delete the stored photo when the user creation fails', async () => {
      givenActorAndTarget(Role.ADMIN, Role.USER);
      mockAvatarStorage.save.mockResolvedValue(NEW_KEY);
      mockUsersRepo.create.mockRejectedValue(new ConflictException('Email already exists'));

      await expect(
        service.createByAdmin(actorPayload('actor', Role.ADMIN), dto, await pngUpload()),
      ).rejects.toThrow(ConflictException);
      expect(mockAvatarStorage.remove).toHaveBeenCalledWith(NEW_KEY);
    });

    it('should forbid an ADMIN from creating a SUPER_ADMIN', async () => {
      givenActorAndTarget(Role.ADMIN, Role.USER);

      await expect(
        service.createByAdmin(actorPayload('actor', Role.ADMIN), {
          ...dto,
          role: Role.SUPER_ADMIN,
        }),
      ).rejects.toThrow(ForbiddenException);
      expect(mockUsersRepo.create).not.toHaveBeenCalled();
    });

    it('should use the stored role, not the (possibly stale) token role', async () => {
      givenActorAndTarget(Role.EDITOR, Role.USER);

      await expect(
        service.createByAdmin(actorPayload('actor', Role.SUPER_ADMIN), {
          ...dto,
          role: Role.ADMIN,
        }),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('updateByAdmin()', () => {
    it('should let an ADMIN edit another ADMIN', async () => {
      givenActorAndTarget(Role.ADMIN, Role.ADMIN);
      mockUsersRepo.update.mockResolvedValue(safeUser({ name: 'Renamed' }));

      await service.updateByAdmin(actorPayload('actor', Role.ADMIN), 'target', {
        name: 'Renamed',
      });

      expect(mockUsersRepo.update).toHaveBeenCalledWith('target', {
        name: 'Renamed',
        email: undefined,
      });
    });

    it('should remove the photo of a user the caller can manage', async () => {
      givenActorAndTarget(Role.ADMIN, Role.EDITOR);
      mockUsersRepo.findAvatarKey.mockResolvedValue(OLD_KEY);
      mockUsersRepo.update.mockResolvedValue(safeUser());

      await service.updateByAdmin(actorPayload('actor', Role.ADMIN), 'target', {
        removeAvatar: true,
      });

      expect(mockUsersRepo.update.mock.calls[0][1]).toMatchObject({ avatarKey: null });
      expect(mockAvatarStorage.remove).toHaveBeenCalledWith(OLD_KEY);
    });

    it('should not touch the photo of a user the caller cannot manage', async () => {
      givenActorAndTarget(Role.ADMIN, Role.SUPER_ADMIN);

      await expect(
        service.updateByAdmin(actorPayload('actor', Role.ADMIN), 'target', {}, await pngUpload()),
      ).rejects.toThrow(ForbiddenException);
      expect(mockAvatarStorage.save).not.toHaveBeenCalled();
      expect(mockAvatarStorage.remove).not.toHaveBeenCalled();
    });

    it('should forbid an ADMIN from editing a SUPER_ADMIN', async () => {
      givenActorAndTarget(Role.ADMIN, Role.SUPER_ADMIN);

      await expect(
        service.updateByAdmin(actorPayload('actor', Role.ADMIN), 'target', { name: 'x' }),
      ).rejects.toThrow(ForbiddenException);
      expect(mockUsersRepo.update).not.toHaveBeenCalled();
    });

    it('should propagate NotFoundException for an unknown target', async () => {
      mockUsersRepo.findById.mockImplementation(async (id: string) => {
        if (id === 'actor') return safeUser({ id: 'actor', role: Role.ADMIN });
        throw new NotFoundException();
      });

      await expect(
        service.updateByAdmin(actorPayload('actor', Role.ADMIN), 'missing', { name: 'x' }),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('updateRole()', () => {
    it('should let an ADMIN promote a USER to EDITOR', async () => {
      const dto: UpdateUserRoleRequest = { role: Role.EDITOR };
      givenActorAndTarget(Role.ADMIN, Role.USER);
      mockUsersRepo.updateRole.mockResolvedValue(safeUser({ role: Role.EDITOR }));

      const result = await service.updateRole(actorPayload('actor', Role.ADMIN), 'target', dto);

      expect(mockUsersRepo.updateRole).toHaveBeenCalledWith('target', Role.EDITOR);
      expect(result.role).toBe(Role.EDITOR);
    });

    it('should let a SUPER_ADMIN demote another SUPER_ADMIN', async () => {
      givenActorAndTarget(Role.SUPER_ADMIN, Role.SUPER_ADMIN);
      mockUsersRepo.updateRole.mockResolvedValue(safeUser({ role: Role.ADMIN }));

      await service.updateRole(actorPayload('actor', Role.SUPER_ADMIN), 'target', {
        role: Role.ADMIN,
      });

      expect(mockUsersRepo.updateRole).toHaveBeenCalledWith('target', Role.ADMIN);
    });

    it.each([
      ['demote a SUPER_ADMIN', Role.SUPER_ADMIN, Role.ADMIN],
      ['promote someone to SUPER_ADMIN', Role.USER, Role.SUPER_ADMIN],
    ])('should forbid an ADMIN to %s', async (_label, targetRole, newRole) => {
      givenActorAndTarget(Role.ADMIN, targetRole);

      await expect(
        service.updateRole(actorPayload('actor', Role.ADMIN), 'target', { role: newRole }),
      ).rejects.toThrow(ForbiddenException);
      expect(mockUsersRepo.updateRole).not.toHaveBeenCalled();
    });

    it('should forbid changing your own role', async () => {
      givenActorAndTarget(Role.SUPER_ADMIN, Role.SUPER_ADMIN, true);

      await expect(
        service.updateRole(actorPayload('actor', Role.SUPER_ADMIN), 'actor', {
          role: Role.ADMIN,
        }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should propagate non-404 database errors', async () => {
      givenActorAndTarget(Role.ADMIN, Role.USER);
      mockUsersRepo.updateRole.mockRejectedValue(dbError());

      await expect(
        service.updateRole(actorPayload('actor', Role.ADMIN), 'target', { role: Role.EDITOR }),
      ).rejects.toThrow('Connection refused');
    });
  });

  describe('changePassword()', () => {
    const dto = { password: 'brand-new-pass' };

    it('should hash the new password and stamp passwordChangedAt', async () => {
      givenActorAndTarget(Role.ADMIN, Role.EDITOR);
      mockUsersRepo.update.mockResolvedValue(safeUser());

      await service.changePassword(actorPayload('actor', Role.ADMIN), 'target', dto);

      const [id, data] = mockUsersRepo.update.mock.calls[0];
      expect(id).toBe('target');
      expect(await bcrypt.compare(dto.password, data.passwordHash)).toBe(true);
      expect(data.passwordChangedAt).toBeInstanceOf(Date);
    });

    it('should let an ADMIN change their own password', async () => {
      givenActorAndTarget(Role.ADMIN, Role.ADMIN, true);
      mockUsersRepo.update.mockResolvedValue(safeUser());

      await service.changePassword(actorPayload('actor', Role.ADMIN), 'actor', dto);

      expect(mockUsersRepo.update).toHaveBeenCalled();
    });

    it.each([Role.ADMIN, Role.SUPER_ADMIN])(
      'should forbid an ADMIN from changing the password of a %s',
      async (targetRole) => {
        givenActorAndTarget(Role.ADMIN, targetRole);

        await expect(
          service.changePassword(actorPayload('actor', Role.ADMIN), 'target', dto),
        ).rejects.toThrow(ForbiddenException);
        expect(mockUsersRepo.update).not.toHaveBeenCalled();
      },
    );

    it('should let a SUPER_ADMIN change another SUPER_ADMIN password', async () => {
      givenActorAndTarget(Role.SUPER_ADMIN, Role.SUPER_ADMIN);
      mockUsersRepo.update.mockResolvedValue(safeUser());

      await service.changePassword(actorPayload('actor', Role.SUPER_ADMIN), 'target', dto);

      expect(mockUsersRepo.update).toHaveBeenCalled();
    });
  });

  // ── list ────────────────────────────────────────────────────────────────────

  describe('list()', () => {
    const query: PaginationQueryRequest = { page: 1, limit: 10 };

    it('should return a paginated list of users with meta', async () => {
      const users = [safeUser(), safeUser({ id: 'cuid_2', email: 'jane@example.com' })];
      mockUsersRepo.findMany.mockResolvedValue({ users, total: 2 });

      const result = await service.list(query);

      expect(result).toEqual({
        data: users,
        meta: { page: 1, limit: 10, total: 2, totalPages: 1 },
      });
    });

    it('should return empty data and total 0 when no users exist', async () => {
      mockUsersRepo.findMany.mockResolvedValue({ users: [], total: 0 });

      const result = await service.list(query);

      expect(result.data).toEqual([]);
      expect(result.meta.total).toBe(0);
      expect(result.meta.totalPages).toBe(0);
    });

    it('should calculate correct totalPages for multi-page results', async () => {
      mockUsersRepo.findMany.mockResolvedValue({ users: [safeUser()], total: 25 });

      const result = await service.list({ page: 1, limit: 10 });

      expect(result.meta.totalPages).toBe(3);
    });

    it('should use skip: 0 for the first page', async () => {
      mockUsersRepo.findMany.mockResolvedValue({ users: [], total: 0 });

      await service.list({ page: 1, limit: 10 });

      expect(mockUsersRepo.findMany).toHaveBeenCalledWith(0, 10);
    });

    it('should apply correct skip/take for page 2', async () => {
      mockUsersRepo.findMany.mockResolvedValue({ users: [], total: 20 });

      await service.list({ page: 2, limit: 5 });

      expect(mockUsersRepo.findMany).toHaveBeenCalledWith(5, 5);
    });

    it('should never return passwordHash for any user in the list', async () => {
      mockUsersRepo.findMany.mockResolvedValue({
        users: [safeUser(), safeUser({ id: 'cuid_2' })],
        total: 2,
      });

      const result = await service.list(query);

      result.data.forEach((user: any) => {
        expect(user.passwordHash).toBeUndefined();
      });
    });

    it('should propagate database errors', async () => {
      mockUsersRepo.findMany.mockRejectedValue(dbError());

      await expect(service.list(query)).rejects.toThrow('Connection refused');
    });
  });
});
