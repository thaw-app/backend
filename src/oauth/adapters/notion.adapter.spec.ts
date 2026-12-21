import { HttpException, Logger } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { NotionAdapter } from './notion.adapter.js';

const REDIRECT_URI = 'https://api.example.com/floe/oauth/callback';

beforeAll(() => {
  Logger.overrideLogger(false);
});

const configService = {
  getOrThrow: (key: string) => `${key.toLowerCase()}-value`,
} as unknown as ConfigService;

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

describe('NotionAdapter', () => {
  const adapter = new NotionAdapter(configService);

  beforeEach(() => {
    vi.spyOn(globalThis, 'fetch');
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('builds the authorize URL without PKCE', () => {
    const url = new URL(
      adapter.getAuthorizeUrl('state-1', REDIRECT_URI, 'c'.repeat(43)),
    );

    expect(url.origin + url.pathname).toBe(
      'https://api.notion.com/v1/oauth/authorize',
    );
    expect(Object.fromEntries(url.searchParams)).toEqual({
      owner: 'user',
      response_type: 'code',
      client_id: 'notion_client_id-value',
      redirect_uri: REDIRECT_URI,
      state: 'state-1',
    });
  });

  it('sends the credentials with Basic auth and a JSON body', async () => {
    vi.mocked(fetch).mockResolvedValue(
      jsonResponse({ access_token: 'ntn_x', token_type: 'bearer' }),
    );

    await adapter.exchangeToken(
      {
        grant_type: 'authorization_code',
        code: 'code-1',
        code_verifier: 'v'.repeat(43),
      },
      REDIRECT_URI,
    );

    const [url, init] = vi.mocked(fetch).mock.calls[0];
    const credentials = Buffer.from(
      'notion_client_id-value:notion_client_secret-value',
    ).toString('base64');

    expect(url).toBe('https://api.notion.com/v1/oauth/token');
    expect(init?.headers).toEqual({
      'Authorization': `Basic ${credentials}`,
      'Notion-Version': '2026-12-01',
      'Content-Type': 'application/json',
    });
    expect(JSON.parse(init?.body as string)).toEqual({
      grant_type: 'authorization_code',
      code: 'code-1',
      redirect_uri: REDIRECT_URI,
    });
  });

  it('maps Notion errors to error and error_description', async () => {
    vi.mocked(fetch).mockResolvedValue(
      jsonResponse(
        {
          object: 'error',
          status: 400,
          code: 'invalid_grant',
          message: 'Invalid code.',
          request_id: 'req-1',
        },
        400,
      ),
    );

    const error = await adapter
      .exchangeToken(
        { grant_type: 'authorization_code', code: 'code-1' },
        REDIRECT_URI,
      )
      .catch((error: unknown) => error);

    expect(error).toBeInstanceOf(HttpException);
    expect((error as HttpException).getStatus()).toBe(400);
    expect((error as HttpException).getResponse()).toEqual({
      error: 'invalid_grant',
      error_description: 'Invalid code.',
      requestId: 'req-1',
    });
  });
});
