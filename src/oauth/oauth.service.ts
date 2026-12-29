import { Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { type Env, FLOE_CALLBACK_URL, OAUTH_PATH } from '@/config';
import { GithubAdapter, LinearAdapter, NotionAdapter } from '@/oauth/adapters';
import type { TokenRequestDto } from '@/oauth/dto';
import type { OAuthAdapter, OAuthTokenResponse } from '@/oauth/interfaces';

@Injectable()
export class OAuthService {
  private readonly adapters: Map<string, OAuthAdapter>;

  constructor(
    private readonly configService: ConfigService<Env>,
    linearAdapter: LinearAdapter,
    private readonly notionAdapter: NotionAdapter,
    githubAdapter: GithubAdapter,
  ) {
    this.adapters = new Map<string, OAuthAdapter>([
      ['github', githubAdapter],
      ['linear', linearAdapter],
      ['notion', notionAdapter],
    ]);
  }

  getAuthorizeUrl(
    provider: string,
    state: string,
    codeChallenge: string,
  ): Promise<string> {
    const adapter = this.getAdapter(provider);
    return adapter.getAuthorizeUrl(state, this.getCallbackUrl(), codeChallenge);
  }

  async getAppCallbackUrl(query: Record<string, string>): Promise<string> {
    const params = await this.notionAdapter.getCallbackQuery(query);
    return `${FLOE_CALLBACK_URL}?${new URLSearchParams(params)}`;
  }

  async exchangeToken(
    provider: string,
    request: TokenRequestDto,
  ): Promise<OAuthTokenResponse> {
    const adapter = this.getAdapter(provider);
    return adapter.exchangeToken(request, this.getCallbackUrl());
  }

  private getAdapter(provider: string): OAuthAdapter {
    const adapter = this.adapters.get(provider);
    if (!adapter) {
      throw new NotFoundException(`No adapter found for provider: ${provider}`);
    }

    return adapter;
  }

  private getCallbackUrl(): string {
    const appUrl = this.configService.getOrThrow('APP_URL', { infer: true });
    return `${appUrl}/${OAUTH_PATH}/callback`;
  }
}
