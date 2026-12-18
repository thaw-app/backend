import { Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OAUTH_PATH } from '@/config';
import { NotionAdapter } from '@/oauth/adapters';
import { TokenRequestDto } from '@/oauth/dto';
import type { OAuthAdapter, OAuthTokenResponse } from '@/oauth/interfaces';

@Injectable()
export class OAuthService {
  private readonly adapters: Record<string, OAuthAdapter>;

  constructor(
    private readonly configService: ConfigService,
    notionAdapter: NotionAdapter,
  ) {
    this.adapters = {
      notion: notionAdapter,
    };
  }

  getAuthorizeUrl(provider: string, state: string): string {
    const adapter = this.getAdapter(provider);
    return adapter.getAuthorizeUrl(state, this.getCallbackUrl());
  }

  async exchangeToken(
    provider: string,
    tokenRequestDto: TokenRequestDto,
  ): Promise<OAuthTokenResponse> {
    const adapter = this.getAdapter(provider);
    return adapter.exchangeToken(tokenRequestDto, this.getCallbackUrl());
  }

  private getAdapter(provider: string): OAuthAdapter {
    const adapter = this.adapters[provider];
    if (!adapter)
      throw new NotFoundException(`No adapter found for provider: ${provider}`);

    return adapter;
  }

  private getCallbackUrl(): string {
    const appUrl = this.configService.getOrThrow<string>('APP_URL');
    return `${appUrl}/${OAUTH_PATH}/callback`;
  }
}
