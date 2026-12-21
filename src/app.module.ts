import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER } from '@nestjs/core';
import { OAuthExceptionFilter } from '@/common';
import { envSchema } from '@/config/';
import { HealthModule } from './health/health.module.js';
import { OAuthModule } from './oauth/oauth.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({ validate: (env) => envSchema.parse(env) }),
    HealthModule,
    OAuthModule,
  ],
  controllers: [],
  providers: [{ provide: APP_FILTER, useClass: OAuthExceptionFilter }],
})
export class AppModule {}
