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
  // expires_in?: number;
}
