import type { OAuthTokenResponse } from './oauth.interface.js';

export interface NotionTokenResponse extends OAuthTokenResponse {
  token_type: 'bearer';
  bot_id: string;
  workspace_id: string;
  workspace_name: string | null;
  workspace_icon: string | null;
  owner: { type: 'user' | 'workspace' };
  duplicated_template_id: string | null;
}
