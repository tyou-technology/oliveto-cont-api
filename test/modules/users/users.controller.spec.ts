import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { PaginationQueryRequest } from '@common/dto/pagination.dto';
import { Role } from '@common/types/enums';
import { UpdateUserRequest, UpdateUserRoleRequest } from '@modules/users/dto/update-user.request';
import { UsersController } from '@modules/users/resource/users.controller';
import { UsersService } from '@modules/users/service/users.service';

// ── Fixtures ──────────────────────────────────────────────────────────────────

const mockUser = {
  id: 'cuid_1',
  email: 'john@example.com',
  name: 'John Doe',
  role: Role.USER,
  avatarUrl: null,
  createdAt: new Date('2026-01-01'),
  updatedAt: new Date('2026-01-01'),
};

const mockAdminUser = { ...mockUser, id: 'cuid_admin', role: Role.ADMIN };

const mockUsersService = {
  findById: jest.fn(),
  update: jest.fn(),
  updateRole: jest.fn(),
  list: jest.fn(),
  createByAdmin: jest.fn(),
  updateByAdmin: jest.fn(),
  changePassword: jest.fn(),
};

// ── Suite ─────────────────────────────────────────────────────────────────────

describe('UsersController', () => {
  let controller: UsersController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [UsersController],
      providers: [{ provide: UsersService, useValue: mockUsersService }],
    }).compile();

    controller = module.get<UsersController>(UsersController);
    jest.clearAllMocks();
  });

  // ── GET /users/me ───────────────────────────────────────────────────────────

  describe('getMe()', () => {
    it('should return the current authenticated user profile with _links', async () => {
      mockUsersService.findById.mockResolvedValue(mockUser);

      const result = await controller.getMe(mockUser as any);

      expect(mockUsersService.findById).toHaveBeenCalledWith(mockUser.id);
      expect(result.data).toEqual(mockUser);
      expect(result._links.self).toBeDefined();
    });

    it('should propagate NotFoundException if user no longer exists', async () => {
      mockUsersService.findById.mockRejectedValue(new NotFoundException());

      await expect(controller.getMe(mockUser as any)).rejects.toThrow(NotFoundException);
    });
  });

  // ── PATCH /users/me ─────────────────────────────────────────────────────────

  describe('updateMe()', () => {
    const dto: UpdateUserRequest = { name: 'John Updated' };

    it('should update and return the current user profile with _links', async () => {
      const updated = { ...mockUser, name: 'John Updated' };
      mockUsersService.update.mockResolvedValue(updated);

      const result = await controller.updateMe(mockUser as any, dto);

      expect(mockUsersService.update).toHaveBeenCalledWith(mockUser.id, dto, undefined);
      expect(result.data).toEqual(updated);
      expect(result._links.self).toBeDefined();
    });

    it('should only update the authenticated user own profile — not another user', async () => {
      const anotherUserId = 'cuid_other';
      mockUsersService.update.mockResolvedValue({ ...mockUser, id: anotherUserId });

      // Controller must pass currentUser.id, never an id from a route param
      await controller.updateMe(mockUser as any, dto);

      const calledId = mockUsersService.update.mock.calls[0][0];
      expect(calledId).toBe(mockUser.id);
      expect(calledId).not.toBe(anotherUserId);
    });
  });

  // ── GET /users ──────────────────────────────────────────────────────────────

  describe('listUsers()', () => {
    const query: PaginationQueryRequest = { page: 1, limit: 10 };

    it('should return a paginated list with _links when called by an admin', async () => {
      const paginatedResult = {
        data: [mockUser, mockAdminUser],
        meta: { page: 1, limit: 10, total: 2, totalPages: 1 },
      };
      mockUsersService.list.mockResolvedValue(paginatedResult);

      const result = await controller.listUsers(query);

      expect(mockUsersService.list).toHaveBeenCalledWith(query);
      expect(result).toMatchObject(paginatedResult);
      expect(result._links.self).toBeDefined();
    });

    it('should pass pagination query to the service', async () => {
      const bigQuery: PaginationQueryRequest = { page: 3, limit: 20 };
      mockUsersService.list.mockResolvedValue({ data: [], meta: {} });

      await controller.listUsers(bigQuery);

      expect(mockUsersService.list).toHaveBeenCalledWith(bigQuery);
    });
  });

  // ── PATCH /users/:id/role ───────────────────────────────────────────────────

  describe('updateUserRole()', () => {
    const dto: UpdateUserRoleRequest = { role: Role.EDITOR };

    it('should delegate to the service with the caller and return _links', async () => {
      const updated = { ...mockUser, role: Role.EDITOR };
      mockUsersService.updateRole.mockResolvedValue(updated);

      const result = await controller.updateUserRole('cuid_1', dto, mockAdminUser as any);

      expect(mockUsersService.updateRole).toHaveBeenCalledWith(mockAdminUser, 'cuid_1', dto);
      expect(result.data.role).toBe(Role.EDITOR);
      expect(result._links.self).toBeDefined();
    });

    it('should propagate the policy ForbiddenException (e.g. own role)', async () => {
      mockUsersService.updateRole.mockRejectedValue(new ForbiddenException());

      await expect(
        controller.updateUserRole(mockAdminUser.id, { role: Role.USER }, mockAdminUser as any),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw NotFoundException when the target user does not exist', async () => {
      mockUsersService.updateRole.mockRejectedValue(new NotFoundException());

      await expect(
        controller.updateUserRole('nonexistent', dto, mockAdminUser as any),
      ).rejects.toThrow(NotFoundException);
    });
  });

  // ── POST /users, PATCH /users/:id, PATCH /users/:id/password ────────────────

  describe('createUser()', () => {
    it('should create through the service and return the user with _links', async () => {
      const dto = { name: 'N', email: 'n@x.com', password: 'password123', role: Role.EDITOR };
      mockUsersService.createByAdmin.mockResolvedValue({ ...mockUser, role: Role.EDITOR });

      const result = await controller.createUser(dto, mockAdminUser as any);

      expect(mockUsersService.createByAdmin).toHaveBeenCalledWith(mockAdminUser, dto, undefined);
      expect(result._links.collection).toBeDefined();
    });
  });

  describe('updateUser()', () => {
    it('should update through the service', async () => {
      mockUsersService.updateByAdmin.mockResolvedValue({ ...mockUser, name: 'X' });

      const result = await controller.updateUser('cuid_1', { name: 'X' }, mockAdminUser as any);

      expect(mockUsersService.updateByAdmin).toHaveBeenCalledWith(
        mockAdminUser,
        'cuid_1',
        { name: 'X' },
        undefined,
      );
      expect(result.data.name).toBe('X');
    });
  });

  describe('changeUserPassword()', () => {
    it('should delegate to the service and return nothing', async () => {
      mockUsersService.changePassword.mockResolvedValue(undefined);

      const result = await controller.changeUserPassword(
        'cuid_1',
        { password: 'password123' },
        mockAdminUser as any,
      );

      expect(mockUsersService.changePassword).toHaveBeenCalledWith(mockAdminUser, 'cuid_1', {
        password: 'password123',
      });
      expect(result).toBeUndefined();
    });
  });
});
