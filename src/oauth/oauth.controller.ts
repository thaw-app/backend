import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Param,
  Post,
  Query,
  Redirect,
} from '@nestjs/common';
import { OAUTH_PATH } from '@/config';
import { type TokenRequestDto, tokenRequestSchema } from '@/oauth/dto';
import { OAuthService } from './oauth.service.js';

@Controller(OAUTH_PATH)
export class OAuthController {
  constructor(private readonly oauthService: OAuthService) {}

  @Get('callback')
  @Header('Cache-Control', 'no-store')
  @Redirect()
  callback(@Query() query: Record<string, string>) {
    return { url: `floe://oauth/callback?${new URLSearchParams(query)}` };
  }

  @Get(':provider/authorize')
  @Header('Cache-Control', 'no-store')
  @Redirect()
  authorize(
    @Param('provider') provider: string,
    @Query('state') state: string,
    @Query('code_challenge') codeChallenge?: string,
  ) {
    if (!state) {
      throw new BadRequestException('State parameter is required');
    }
    const url = this.oauthService.getAuthorizeUrl(
      provider,
      state,
      codeChallenge,
    );
    return { url };
  }

  @Post(':provider/token')
  @Header('Cache-Control', 'no-store')
  @HttpCode(200)
  token(
    @Param('provider') provider: string,
    @Body({ schema: tokenRequestSchema }) tokenRequestDto: TokenRequestDto,
  ) {
    return this.oauthService.exchangeToken(provider, tokenRequestDto);
  }
}
