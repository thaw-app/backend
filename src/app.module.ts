import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { envSchema } from '@/config/';
import { OAuthModule } from './oauth/oauth.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({ validate: (env) => envSchema.parse(env) }),
    OAuthModule,
  ],
  controllers: [],
  providers: [],
})
export class AppModule {}
