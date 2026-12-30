import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { GithubAdapter, LinearAdapter, NotionAdapter } from '@/oauth/adapters';
import { OAuthController } from './oauth.controller.js';
import { OAuthService } from './oauth.service.js';

@Module({
  imports: [ConfigModule],
  controllers: [OAuthController],
  providers: [OAuthService, GithubAdapter, LinearAdapter, NotionAdapter],
})
export class OAuthModule {}
