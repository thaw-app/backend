import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { envSchema } from '@/config/';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { OAuthModule } from './oauth/oauth.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({ validate: (env) => envSchema.parse(env) }),
    OAuthModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
