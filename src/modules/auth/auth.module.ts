import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { Redis } from 'ioredis';
import { UsersModule } from '@modules/users/users.module';
import { AuthController } from '@modules/auth/resource/auth.controller';
import { AuthService } from '@modules/auth/service/auth.service';
import { TokenBlacklistService } from '@modules/auth/service/token-blacklist.service';
import { JwtStrategy } from '@modules/auth/strategies/jwt.strategy';
import { CsrfOriginGuard } from '@common/guards/csrf-origin.guard';
import { REDIS_CLIENT } from '@modules/auth/constants/auth.constants';

@Module({
  imports: [
    PassportModule,
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.get<string>('JWT_SECRET'),
        signOptions: { expiresIn: config.get<string>('JWT_EXPIRES_IN') },
      }),
    }),
    UsersModule,
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    TokenBlacklistService,
    JwtStrategy,
    CsrfOriginGuard,
    {
      provide: REDIS_CLIENT,
      inject: [ConfigService],
      useFactory: (config: ConfigService): Redis =>
        new Redis(config.get<string>('REDIS_URL') ?? 'redis://localhost:6379', {
          maxRetriesPerRequest: null,
        }),
    },
  ],
  exports: [AuthService],
})
export class AuthModule {}
