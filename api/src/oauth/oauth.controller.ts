import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { OAUTH_PATH } from '@/config';
import { type TokenRequestDto, tokenRequestSchema } from '@/oauth/dto';
import { OAuthService } from './oauth.service.js';

@Controller(OAUTH_PATH)
export class OAuthController {
  constructor(private readonly oauthService: OAuthService) {}

  @Get(':provider/authorize')
  authorize(
    @Param('provider') provider: string,
    @Query('state') state: string,
  ) {
    const url = this.oauthService.getAuthorizeUrl(provider, state);
    return { url };
  }

  @Post(':provider/token')
  token(
    @Param('provider') provider: string,
    @Body({ schema: tokenRequestSchema }) tokenRequestDto: TokenRequestDto,
  ) {
    return this.oauthService.exchangeToken(provider, {
      ...tokenRequestDto,
    });
  }
}
