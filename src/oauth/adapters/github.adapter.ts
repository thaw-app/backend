import { Injectable } from '@nestjs/common';
import { GITHUB_AUTHORIZE_URL, GITHUB_TOKEN_URL } from '@/config';
import type {
  GitHubTokenResponse,
  OAuthProviderConfig,
} from '@/oauth/interfaces';
import { BaseAdapter } from './base.adapter.js';

@Injectable()
export class GithubAdapter extends BaseAdapter<GitHubTokenResponse> {
  protected readonly provider: OAuthProviderConfig = {
    authorizeParams: {
      scope: 'notifications repo project read:org read:user read:packages',
    },
    authorizeUrl: GITHUB_AUTHORIZE_URL,
    envPrefix: 'GITHUB',
    name: 'GitHub',
    pkce: true,
    tokenUrl: GITHUB_TOKEN_URL,
  };
}
