import { Injectable } from '@nestjs/common';
import { NOTION_API_URL } from '@/config';
import type {
  NotionTokenResponse,
  OAuthProviderConfig,
  TokenError,
} from '@/oauth/interfaces';
import { BaseAdapter } from './base.adapter.js';

@Injectable()
export class NotionAdapter extends BaseAdapter<NotionTokenResponse> {
  protected readonly provider: OAuthProviderConfig = {
    authorizeParams: { owner: 'user' },
    authorizeUrl: `${NOTION_API_URL}/oauth/authorize`,
    envPrefix: 'NOTION',
    name: 'Notion',
    pkce: false,
    tokenUrl: `${NOTION_API_URL}/oauth/token`,
  };

  protected override getTokenRequest(tokenBody: Record<string, string>) {
    const credentials = Buffer.from(
      `${this.getEnv('CLIENT_ID')}:${this.getEnv('CLIENT_SECRET')}`,
    ).toString('base64');

    return {
      headers: {
        'Authorization': `Basic ${credentials}`,
        'Notion-Version': '2026-12-01',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(tokenBody),
    };
  }

  protected override getTokenError({
    code,
    message,
    request_id: requestId,
  }: Record<string, unknown>): TokenError {
    return { error: code, error_description: message, requestId };
  }
}
