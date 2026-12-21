import type { OAuthTokenResponse } from './oauth.interface.js';

export interface LinearTokenResponse extends OAuthTokenResponse {
  expires_in: number;
  refresh_token: string;
  scope: string;
}
