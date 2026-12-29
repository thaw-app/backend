import { NotFoundException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type {
  GithubAdapter,
  LinearAdapter,
  NotionAdapter,
} from '@/oauth/adapters';
import { OAuthService } from './oauth.service.js';

const configService = {
  getOrThrow: () => 'https://api.example.com',
} as unknown as ConfigService;

const fakeAdapter = () => ({
  getAuthorizeUrl: vi.fn(() => 'https://provider.example.com/authorize'),
  exchangeToken: vi.fn(async () => ({
    access_token: 'token',
    token_type: 'bearer',
  })),
});

describe('OAuthService', () => {
  const github = fakeAdapter();
  const linear = fakeAdapter();
  const notion = fakeAdapter();
  const service = new OAuthService(
    configService,
    linear as unknown as LinearAdapter,
    notion as unknown as NotionAdapter,
    github as unknown as GithubAdapter,
  );

  it('passes the callback URL to the adapter', async () => {
    await service.getAuthorizeUrl('github', 'state-1', 'challenge');

    expect(github.getAuthorizeUrl).toHaveBeenCalledWith(
      'state-1',
      'https://api.example.com/floe/oauth/callback/github',
      'challenge',
    );
  });

  it('routes the token exchange to the provider adapter', async () => {
    const request = {
      grant_type: 'refresh_token',
      refresh_token: 'refresh-1',
    } as const;

    await service.exchangeToken('notion', request);

    expect(notion.exchangeToken).toHaveBeenCalledWith(
      request,
      'https://api.example.com/floe/oauth/callback/notion',
    );
    expect(linear.exchangeToken).not.toHaveBeenCalled();
  });

  it('rejects an unknown provider', () => {
    expect(() =>
      service.getAuthorizeUrl('gitlab', 'state-1', 'challenge'),
    ).toThrow(NotFoundException);
  });
});
