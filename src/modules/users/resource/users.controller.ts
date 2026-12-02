import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiConsumes,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Request } from 'express';
import { CurrentUser } from '@common/decorators/current-user.decorator';
import { Roles } from '@common/decorators/roles.decorator';
import { RolesGuard } from '@common/guards/roles.guard';
import { PaginationQueryRequest } from '@common/dto/pagination.dto';
import { Role } from '@common/types/enums';
import { JwtPayload } from '@common/types/jwt-payload.type';
import { BYTES_PER_MB, IMAGE_UPLOAD } from '@common/uploads/image-upload.constants';
import { USER_ACTIONS, USER_AVATAR, USERS_ROUTES } from '@modules/users/constants/users.constants';
import { enrichEvent } from '@common/utils/enrich-event.util';
import { AdminCreateUserRequest } from '@modules/users/dto/create-user.request';
import {
  AdminUpdateUserRequest,
  ChangeUserPasswordRequest,
  UpdateUserRequest,
  UpdateUserRoleRequest,
} from '@modules/users/dto/update-user.request';
import { UserEntity } from '@modules/users/entity/user.entity';
import { UsersService } from '@modules/users/service/users.service';

// JSON still works: multer only parses multipart requests.
const avatarInterceptor = FileInterceptor(USER_AVATAR.field, {
  limits: { fileSize: IMAGE_UPLOAD.hardCeilingMb * BYTES_PER_MB, files: 1 },
});
const AVATAR_CONSUMES = ['multipart/form-data', 'application/json'];
const INVALID_AVATAR = 'Avatar is not a PNG, JPEG or WebP image within the size limit';

/** Names of the fields the request actually changed, for the wide event. */
const changedFields = (dto: object, avatar?: Express.Multer.File): string[] => {
  const fields = Object.entries(dto)
    .filter(([, value]) => value !== undefined)
    .map(([key]) => key);
  return avatar ? [...fields, USER_AVATAR.field] : fields;
};

@ApiTags('users')
@ApiBearerAuth()
@Controller(USERS_ROUTES.BASE)
@UseGuards(RolesGuard)
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @ApiOperation({ summary: 'Get current user profile' })
  @ApiOkResponse({ type: UserEntity })
  @ApiNotFoundResponse({ description: 'User not found' })
  @Get(USERS_ROUTES.ME)
  async getMe(@CurrentUser() currentUser: JwtPayload, @Req() req?: Request) {
    const user = await this.usersService.findById(currentUser.id);

    enrichEvent(req, {
      user: {
        action: USER_ACTIONS.PROFILE_VIEW,
        id: user.id,
        role: user.role,
      },
    });

    return {
      data: user,
      _links: {
        self: { href: '/users/me', method: 'GET' },
        update: { href: '/users/me', method: 'PATCH' },
      },
    };
  }

  @ApiOperation({ summary: 'Update current user profile, own photo included' })
  @ApiConsumes(...AVATAR_CONSUMES)
  @ApiOkResponse({ type: UserEntity })
  @ApiBadRequestResponse({ description: INVALID_AVATAR })
  @Patch(USERS_ROUTES.ME)
  @UseInterceptors(avatarInterceptor)
  async updateMe(
    @CurrentUser() currentUser: JwtPayload,
    @Body() dto: UpdateUserRequest,
    @UploadedFile() avatar?: Express.Multer.File,
    @Req() req?: Request,
  ) {
    const user = await this.usersService.update(currentUser.id, dto, avatar);
    const fields_changed = changedFields(dto, avatar);

    enrichEvent(req, {
      user: {
        action: USER_ACTIONS.PROFILE_UPDATE,
        id: user.id,
        role: user.role,
        fields_changed,
      },
    });

    return {
      data: user,
      _links: {
        self: { href: '/users/me', method: 'GET' },
        update: { href: '/users/me', method: 'PATCH' },
      },
    };
  }

  @ApiOperation({ summary: 'List all users (admin only)' })
  @ApiOkResponse({ type: [UserEntity] })
  @Roles(Role.ADMIN)
  @Get()
  async listUsers(@Query() query: PaginationQueryRequest, @Req() req?: Request) {
    const result = await this.usersService.list(query);

    enrichEvent(req, {
      user: {
        action: USER_ACTIONS.LIST,
        total: result.meta.total,
        page: result.meta.page,
        limit: result.meta.limit,
      },
    });

    return {
      ...result,
      _links: {
        self: { href: '/users', method: 'GET' },
      },
    };
  }

  @ApiOperation({ summary: 'Create a user with an initial role (admin only)' })
  @ApiCreatedResponse({ type: UserEntity })
  @ApiConflictResponse({ description: 'Email already exists' })
  @ApiForbiddenResponse({ description: 'Role above the caller' })
  @ApiBadRequestResponse({ description: INVALID_AVATAR })
  @ApiConsumes(...AVATAR_CONSUMES)
  @Roles(Role.ADMIN)
  @Post()
  @UseInterceptors(avatarInterceptor)
  async createUser(
    @Body() dto: AdminCreateUserRequest,
    @CurrentUser() currentUser: JwtPayload,
    @UploadedFile() avatar?: Express.Multer.File,
    @Req() req?: Request,
  ) {
    const user = await this.usersService.createByAdmin(currentUser, dto, avatar);

    enrichEvent(req, {
      user: {
        action: USER_ACTIONS.CREATE,
        id: user.id,
        role: user.role,
        requested_by: currentUser.id,
      },
    });

    return { data: user, _links: this.userLinks(user.id) };
  }

  @ApiOperation({ summary: 'Update a user profile: name, email, photo (admin only)' })
  @ApiOkResponse({ type: UserEntity })
  @ApiNotFoundResponse({ description: 'User not found' })
  @ApiConflictResponse({ description: 'Email already exists' })
  @ApiForbiddenResponse({ description: 'Target has a higher role than the caller' })
  @ApiBadRequestResponse({ description: INVALID_AVATAR })
  @ApiConsumes(...AVATAR_CONSUMES)
  @Roles(Role.ADMIN)
  @Patch(USERS_ROUTES.BY_ID)
  @UseInterceptors(avatarInterceptor)
  async updateUser(
    @Param('id') id: string,
    @Body() dto: AdminUpdateUserRequest,
    @CurrentUser() currentUser: JwtPayload,
    @UploadedFile() avatar?: Express.Multer.File,
    @Req() req?: Request,
  ) {
    const user = await this.usersService.updateByAdmin(currentUser, id, dto, avatar);
    const fields_changed = changedFields(dto, avatar);

    enrichEvent(req, {
      user: {
        action: USER_ACTIONS.ADMIN_UPDATE,
        id: user.id,
        fields_changed,
        requested_by: currentUser.id,
      },
    });

    return { data: user, _links: this.userLinks(user.id) };
  }

  @ApiOperation({ summary: 'Change a user role (admin only)' })
  @ApiOkResponse({ type: UserEntity })
  @ApiNotFoundResponse({ description: 'User not found' })
  @ApiForbiddenResponse({ description: 'Own role, target above caller, or role above caller' })
  @Roles(Role.ADMIN)
  @Patch(USERS_ROUTES.ROLE)
  async updateUserRole(
    @Param('id') id: string,
    @Body() dto: UpdateUserRoleRequest,
    @CurrentUser() currentUser: JwtPayload,
    @Req() req?: Request,
  ) {
    const user = await this.usersService.updateRole(currentUser, id, dto);

    enrichEvent(req, {
      user: {
        action: USER_ACTIONS.ROLE_CHANGE,
        id: user.id,
        role_to: user.role,
        requested_by: currentUser.id,
      },
    });

    return { data: user, _links: this.userLinks(id) };
  }

  @ApiOperation({ summary: 'Set a new password for a user (admin only)' })
  @ApiNoContentResponse({ description: 'Password changed; the user must log in again' })
  @ApiNotFoundResponse({ description: 'User not found' })
  @ApiForbiddenResponse({ description: 'Caller cannot change this user password' })
  @Roles(Role.ADMIN)
  @HttpCode(HttpStatus.NO_CONTENT)
  @Patch(USERS_ROUTES.PASSWORD)
  async changeUserPassword(
    @Param('id') id: string,
    @Body() dto: ChangeUserPasswordRequest,
    @CurrentUser() currentUser: JwtPayload,
    @Req() req?: Request,
  ): Promise<void> {
    await this.usersService.changePassword(currentUser, id, dto);

    enrichEvent(req, {
      user: {
        action: USER_ACTIONS.PASSWORD_CHANGE,
        id,
        self: id === currentUser.id,
        requested_by: currentUser.id,
      },
    });
  }

  private userLinks(id: string) {
    return {
      self: { href: `/users/${id}`, method: 'PATCH' },
      role: { href: `/users/${id}/role`, method: 'PATCH' },
      password: { href: `/users/${id}/password`, method: 'PATCH' },
      collection: { href: '/users', method: 'GET' },
    };
  }
}
