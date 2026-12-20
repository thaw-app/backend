import type { TokenRequestDto } from '@/oauth/dto';

export interface OAuthAdapter {
  getAuthorizeUrl(
    state: string,
    redirectURI: string,
    codeChallenge?: string,
  ): string;
  exchangeToken(
    tokenRequestDto: TokenRequestDto,
    redirectURI: string,
  ): Promise<OAuthTokenResponse>;
}

// So the contract does not depend on specific OAuth providers
export interface OAuthTokenResponse {
  access_token: string;
  token_type: string;
  refresh_token?: string | null;
}

export interface OAuthProviderConfig {
  name: string;
  envPrefix: string;
  authorizeUrl: string;
  tokenUrl: string;
  pkce: boolean;
  authorizeParams?: Record<string, string>; // owner, scope...
  tokenHeaders?: Record<string, string>; // Notion-Version...
  credentialsIn?: 'header' | 'body'; // Header by default, GitHub uses 'body'
}
