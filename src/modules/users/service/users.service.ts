import { Injectable } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { PaginationQueryRequest } from '@common/dto/pagination.dto';
import { JwtPayload } from '@common/types/jwt-payload.type';
import { BCRYPT_SALT_ROUNDS } from '@modules/users/constants/users.constants';
import { AdminCreateUserRequest, CreateUserRequest } from '@modules/users/dto/create-user.request';
import {
  AdminUpdateUserRequest,
  ChangeUserPasswordRequest,
  UpdateUserRequest,
  UpdateUserRoleRequest,
} from '@modules/users/dto/update-user.request';
import { UserAvatarService } from '@modules/users/avatar/user-avatar.service';
import { UserEntity } from '@modules/users/entity/user.entity';
import { userAccessPolicy, UserAccessSubject } from '@modules/users/policy/user-access.policy';
import { UsersRepository } from '@modules/users/repository/users.repository';
import { UpdateUserData } from '@modules/users/types/user-data.type';

@Injectable()
export class UsersService {
  constructor(
    private readonly usersRepo: UsersRepository,
    private readonly avatars: UserAvatarService,
  ) {}

  async findByEmail(email: string) {
    return this.usersRepo.findByEmail(email);
  }

  async findById(id: string) {
    return this.usersRepo.findById(id);
  }

  async findSessionState(id: string) {
    return this.usersRepo.findSessionState(id);
  }

  async create(dto: CreateUserRequest) {
    const { password, name, email, avatarUrl } = dto;
    const passwordHash = await this.hash(password);
    return this.usersRepo.create({ name, email, passwordHash, avatarUrl });
  }

  /** Self-service profile update (`PATCH /users/me`), own photo included. */
  async update(id: string, dto: UpdateUserRequest, avatar?: Express.Multer.File) {
    const { password, name, removeAvatar } = dto;
    const data: UpdateUserData = { name };
    if (password) {
      data.passwordHash = await this.hash(password);
      data.passwordChangedAt = new Date();
    }
    return this.updateWithAvatar(id, data, avatar, removeAvatar);
  }

  async createByAdmin(
    actor: JwtPayload,
    dto: AdminCreateUserRequest,
    avatar?: Express.Multer.File,
  ) {
    const actorState = await this.loadActor(actor);
    userAccessPolicy.assertCanAssign(actorState, dto.role);

    const { password, name, email, role } = dto;
    const passwordHash = await this.hash(password);
    const avatarKey = avatar ? await this.avatars.store(avatar) : undefined;
    return this.avatars.withRollback(avatarKey, () =>
      this.usersRepo.create({ name, email, passwordHash, role, avatarKey }),
    );
  }

  async updateByAdmin(
    actor: JwtPayload,
    id: string,
    dto: AdminUpdateUserRequest,
    avatar?: Express.Multer.File,
  ) {
    const [actorState, target] = await Promise.all([this.loadActor(actor), this.findById(id)]);
    userAccessPolicy.assertCanManage(actorState, target);

    const { name, email, removeAvatar } = dto;
    return this.updateWithAvatar(id, { name, email }, avatar, removeAvatar);
  }

  async updateRole(actor: JwtPayload, id: string, dto: UpdateUserRoleRequest) {
    const [actorState, target] = await Promise.all([this.loadActor(actor), this.findById(id)]);
    userAccessPolicy.assertCanChangeRole(actorState, target, dto.role);
    return this.usersRepo.updateRole(id, dto.role);
  }

  async changePassword(actor: JwtPayload, id: string, dto: ChangeUserPasswordRequest) {
    const [actorState, target] = await Promise.all([this.loadActor(actor), this.findById(id)]);
    userAccessPolicy.assertCanChangePassword(actorState, target);

    const passwordHash = await this.hash(dto.password);
    await this.usersRepo.update(id, { passwordHash, passwordChangedAt: new Date() });
  }

  async list(query: PaginationQueryRequest) {
    const { page = 1, limit = 10 } = query;
    const skip = (page - 1) * limit;
    const { users, total } = await this.usersRepo.findMany(skip, limit);
    return {
      data: users,
      meta: {
        page,
        limit,
        total,
        totalPages: total === 0 ? 0 : Math.ceil(total / limit),
      },
    };
  }

  /**
   * A new file replaces the current photo (and any legacy URL); `removeAvatar`
   * clears both. The old file is deleted only after the DB write commits, and
   * a new file is deleted if the write fails.
   */
  private async updateWithAvatar(
    id: string,
    data: UpdateUserData,
    avatar: Express.Multer.File | undefined,
    removeAvatar: boolean | undefined,
  ): Promise<UserEntity> {
    if (!avatar && !removeAvatar) return this.usersRepo.update(id, data);

    const previousKey = await this.usersRepo.findAvatarKey(id);
    const avatarKey = avatar ? await this.avatars.store(avatar) : null;
    const user = await this.avatars.withRollback(avatarKey ?? undefined, () =>
      this.usersRepo.update(id, { ...data, avatarKey, avatarUrl: null }),
    );
    await this.avatars.remove(previousKey);
    return user;
  }

  /**
   * The role in the access token can be up to 15 min stale; permission checks
   * use the role stored now, so a demoted admin loses power immediately.
   */
  private async loadActor(actor: JwtPayload): Promise<UserAccessSubject> {
    const current = await this.usersRepo.findById(actor.id);
    return { id: current.id, role: current.role };
  }

  private hash(password: string): Promise<string> {
    return bcrypt.hash(password, BCRYPT_SALT_ROUNDS);
  }
}
