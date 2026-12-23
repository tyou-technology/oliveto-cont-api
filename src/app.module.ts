import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { BullModule } from '@nestjs/bullmq';
import { ScheduleModule } from '@nestjs/schedule';
import * as Joi from 'joi';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import { PrismaExceptionFilter } from './common/filters/prisma-exception.filter';
import { TransformInterceptor } from './common/interceptors/transform.interceptor';
import { ArticlesModule } from './modules/articles/articles.module';
import { TagsModule } from './modules/tags/tags.module';
import { AuthModule } from './modules/auth/auth.module';
import { LeadsModule } from './modules/leads/leads.module';
import { MailModule } from './modules/mail/mail.module';
import { PrismaModule } from './modules/prisma/prisma.module';
import { UsersModule } from './modules/users/users.module';
import { AnalyticsModule } from './modules/analytics/analytics.module';
import { CalculatorModule } from './modules/calculator/calculator.module';
import { HealthModule } from './modules/health/health.module';
import { PartnersModule } from './modules/partners/partners.module';
import { RevalidationModule } from './modules/revalidation/revalidation.module';
import { CompaniesModule } from './modules/companies/companies.module';
import { TaxGuidesModule } from './modules/tax-guides/tax-guides.module';
import { SERPRO_ENV_SCHEMA } from './modules/tax-guides/constants/serpro-env.schema';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validationSchema: Joi.object({
        NODE_ENV: Joi.string().valid('development', 'production', 'test').default('development'),
        PORT: Joi.number().default(3001),
        DATABASE_URL: Joi.string().required(),
        REDIS_URL: Joi.string().required(),
        JWT_SECRET: Joi.string().min(32).required(),
        JWT_EXPIRES_IN: Joi.string().default('15m'),
        JWT_REFRESH_SECRET: Joi.string().min(32).required(),
        JWT_REFRESH_EXPIRES_IN: Joi.string().default('7d'),
        CORS_ORIGIN: Joi.string().required(),
        RESEND_API_KEY: Joi.string().required(),
        FROM_EMAIL: Joi.string().email().required(),
        ADMIN_NOTIFICATION_EMAIL: Joi.string().email().required(),
        THROTTLE_TTL: Joi.number().default(60000),
        THROTTLE_LIMIT: Joi.number().default(60),
        CNIS_MAX_FILE_MB: Joi.number().default(15),
        EPHEMERAL_STORAGE_DIR: Joi.string().default('./tmp/cnis'),
        SELIC_BACKFILL_START: Joi.string().default('01/01/2021'),
        PUBLIC_API_URL: Joi.string().uri().default('http://localhost:8080/api'),
        PARTNER_LOGO_STORAGE_DIR: Joi.string().default('./uploads/partners'),
        PARTNER_LOGO_MAX_MB: Joi.number().positive().default(2),
        USER_AVATAR_STORAGE_DIR: Joi.string().default('./uploads/avatars'),
        USER_AVATAR_MAX_MB: Joi.number().positive().default(2),
        FRONT_REVALIDATE_URL: Joi.string().uri().optional(),
        REVALIDATE_SECRET: Joi.string().min(32).optional(),
        ...SERPRO_ENV_SCHEMA,
      }),
    }),

    ScheduleModule.forRoot(),
    BullModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        connection: { url: config.get<string>('REDIS_URL') ?? 'redis://localhost:6379' },
      }),
    }),

    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => [
        {
          name: 'default',
          ttl: config.get<number>('THROTTLE_TTL') ?? 60000,
          limit: config.get<number>('THROTTLE_LIMIT') ?? 60,
        },
        {
          // Strict limiter for sensitive public endpoints (auth + lead creation)
          name: 'strict',
          ttl: 60000,
          limit: 10,
        },
      ],
    }),

    PrismaModule,
    UsersModule,
    AuthModule,
    ArticlesModule,
    TagsModule,
    LeadsModule,
    MailModule,
    AnalyticsModule,
    CalculatorModule,
    HealthModule,
    RevalidationModule,
    PartnersModule,
    CompaniesModule,
    TaxGuidesModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_FILTER, useClass: HttpExceptionFilter },
    { provide: APP_FILTER, useClass: PrismaExceptionFilter },
    { provide: APP_INTERCEPTOR, useClass: TransformInterceptor },
  ],
})
export class AppModule {}
