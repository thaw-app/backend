import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { LinearAdapter, NotionAdapter } from '@/oauth/adapters';
import { OAuthController } from './oauth.controller.js';
import { OAuthService } from './oauth.service.js';

@Module({
  imports: [ConfigModule],
  controllers: [OAuthController],
  providers: [OAuthService, LinearAdapter, NotionAdapter],
})
export class OAuthModule {}
