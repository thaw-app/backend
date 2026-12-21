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
    authorizeParams: { scope: 'read,write' },
    authorizeUrl: LINEAR_AUTHORIZE_URL,
    envPrefix: 'LINEAR',
    name: 'Linear',
    pkce: true,
    tokenUrl: LINEAR_TOKEN_URL,
  };
}
