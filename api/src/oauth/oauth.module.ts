import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { NotionAdapter } from '@/oauth/adapters';
import { OAuthController } from './oauth.controller.js';
import { OAuthService } from './oauth.service.js';

@Module({
  imports: [ConfigModule],
  controllers: [OAuthController],
  providers: [OAuthService, NotionAdapter],
})
export class OAuthModule {}
