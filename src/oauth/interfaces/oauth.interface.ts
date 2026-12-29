import type { TokenRequestDto } from '@/oauth/dto';

export interface OAuthAdapter {
  getAuthorizeUrl(
    state: string,
    redirectURI: string,
    codeChallenge: string,
  ): Promise<string>;
  exchangeToken(
    request: TokenRequestDto,
    redirectURI: string,
  ): Promise<OAuthTokenResponse>;
  getCallbackQuery(
    query: Record<string, string>,
  ): Promise<Record<string, string>>;
}

// So the contract does not depend on specific OAuth providers
export interface OAuthTokenResponse {
  access_token: string;
  token_type: string;
  refresh_token?: string | null;
}

export interface OAuthProviderConfig {
  authorizeParams?: Record<string, string>; // owner, scope...
  authorizeUrl: string;
  envPrefix: EnvPrefix;
  name: string;
  pkce: boolean;
  tokenUrl: string;
}

export interface TokenError {
  error: unknown;
  error_description: unknown;
  requestId: unknown;
}

export type EnvPrefix = 'GITHUB' | 'LINEAR' | 'NOTION';
