import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Param,
  Post,
  Query,
  Redirect,
  VERSION_NEUTRAL,
  Version,
} from '@nestjs/common';
import { OAUTH_PATH } from '@/config';
import {
  type AuthorizeQueryDto,
  authorizeQuerySchema,
  type CallbackQuery,
  callbackQuerySchema,
  type TokenRequestDto,
  tokenRequestSchema,
} from '@/oauth/dto';
import { OAuthService } from './oauth.service.js';

@Controller({ path: OAUTH_PATH, version: '1' })
export class OAuthController {
  constructor(private readonly oauthService: OAuthService) {}

  @Get('callback/:provider')
  @Header('Cache-Control', 'no-store')
  @Version(VERSION_NEUTRAL)
  @Redirect()
  async callback(
    @Query({ schema: callbackQuerySchema }) query: CallbackQuery,
    @Param('provider') provider: string,
  ) {
    return { url: await this.oauthService.getAppCallbackUrl(provider, query) };
  }

  @Get(':provider/authorize')
  @Header('Cache-Control', 'no-store')
  @Redirect()
  async authorize(
    @Param('provider') provider: string,
    @Query({ schema: authorizeQuerySchema }) query: AuthorizeQueryDto,
  ) {
    const { state, code_challenge: codeChallenge } = query;
    const url = await this.oauthService.getAuthorizeUrl(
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
