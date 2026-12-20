import { Injectable } from '@nestjs/common';
import { LINEAR_AUTHORIZE_URL, LINEAR_TOKEN_URL } from '@/config';
import type {
  LinearTokenResponse,
  OAuthProviderConfig,
} from '@/oauth/interfaces';
import { BaseAdapter } from './base.adapter.js';

@Injectable()
export class LinearAdapter extends BaseAdapter<LinearTokenResponse> {
  protected readonly provider: OAuthProviderConfig = {
    name: 'Linear',
    envPrefix: 'LINEAR',
    authorizeUrl: LINEAR_AUTHORIZE_URL,
    tokenUrl: LINEAR_TOKEN_URL,
    pkce: true,
    authorizeParams: { scope: 'read,write' },
  };
}
