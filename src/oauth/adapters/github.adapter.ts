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
    name: 'GitHub',
    envPrefix: 'GITHUB',
    authorizeUrl: GITHUB_AUTHORIZE_URL,
    tokenUrl: GITHUB_TOKEN_URL,
    pkce: true,
    credentialsIn: 'body',
    authorizeParams: { scope: 'notifications repo project read:org read:user' },
    tokenHeaders: { 'Accept': 'application/json' },
  };
}
