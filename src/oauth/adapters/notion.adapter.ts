import { Injectable } from '@nestjs/common';
import { NOTION_API_URL } from '@/config';
import type { NotionTokenResponse } from '@/oauth/interfaces';
import { BaseAdapter } from './base.adapter.js';

@Injectable()
export class NotionAdapter extends BaseAdapter<NotionTokenResponse> {
  protected readonly provider = {
    name: 'Notion',
    envPrefix: 'NOTION',
    authorizeUrl: `${NOTION_API_URL}/oauth/authorize`,
    tokenUrl: `${NOTION_API_URL}/oauth/token`,
    pkce: false,
    authorizeParams: { owner: 'user' },
    tokenHeaders: {
      'Notion-Version': '2026-12-01',
    },
  };
}
