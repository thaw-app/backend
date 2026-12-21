import type { OAuthTokenResponse } from './oauth.interface.js';

export interface GitHubTokenResponse extends OAuthTokenResponse {
  scope: string;
  expires_in?: number;
  refresh_token_expires_in?: number;
}
