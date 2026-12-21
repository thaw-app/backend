import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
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
  providers: [],
})
export class AppModule {}
