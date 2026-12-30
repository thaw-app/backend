import { createHash } from 'node:crypto';
import { HttpException, Logger } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { NotionAdapter } from './notion.adapter.js';

const REDIRECT_URI = 'https://api.example.com/floe/oauth/callback/notion';
const VERIFIER = 'v'.repeat(43);
const CHALLENGE = createHash('sha256').update(VERIFIER).digest('base64url');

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
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  const signIn = async () => {
    const url = new URL(
      await adapter.getAuthorizeUrl('state-1', REDIRECT_URI, CHALLENGE),
    );
    return url.searchParams.get('state') ?? '';
  };

  const sealedCode = async () => {
    const query = await adapter.getCallbackQuery({
      code: 'code-1',
      state: await signIn(),
    });
    return new URLSearchParams(query).get('code') ?? '';
  };

  const exchange = (code: string, code_verifier: string) =>
    adapter.exchangeToken(
      { grant_type: 'authorization_code', code, code_verifier },
      REDIRECT_URI,
    );

  it('builds the authorize URL without PKCE', async () => {
    const url = new URL(
      await adapter.getAuthorizeUrl('state-1', REDIRECT_URI, CHALLENGE),
    );

    expect(url.origin + url.pathname).toBe(
      'https://api.notion.com/v1/oauth/authorize',
    );
    expect(Object.fromEntries(url.searchParams)).toEqual({
      owner: 'user',
      response_type: 'code',
      client_id: 'notion_client_id-value',
      redirect_uri: REDIRECT_URI,
      state: expect.not.stringContaining('state-1'),
    });
  });

  it('restores the state and hides the code in the callback', async () => {
    const query = await adapter.getCallbackQuery({
      code: 'code-1',
      state: await signIn(),
    });

    expect(query).toEqual({
      code: expect.not.stringContaining('code-1'),
      state: 'state-1',
    });
  });

  it('keeps the error when the user cancels', async () => {
    expect(
      await adapter.getCallbackQuery({
        error: 'access_denied',
        state: await signIn(),
      }),
    ).toEqual({ error: 'access_denied', state: 'state-1' });
  });

  it('rejects a callback whose state it did not issue', async () => {
    await expect(
      adapter.getCallbackQuery({ code: 'code-1', state: 'state-1' }),
    ).rejects.toMatchObject({ status: 400 });
  });

  it('rejects a callback whose state has expired', async () => {
    const state = await signIn();
    vi.useFakeTimers({ now: Date.now() + 11 * 60 * 1000 });

    await expect(
      adapter.getCallbackQuery({ code: 'code-1', state }),
    ).rejects.toMatchObject({ status: 400 });
  });

  it.each([
    ['another verifier', () => sealedCode(), 'x'.repeat(43)],
    ['a code straight from Notion', async () => 'code-1', VERIFIER],
    ['a sealed state as the code', () => signIn(), VERIFIER],
  ])('rejects %s', async (_, code, verifier) => {
    await expect(exchange(await code(), verifier)).rejects.toMatchObject({
      status: 400,
      response: { error: 'invalid_grant' },
    });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('rejects an expired code', async () => {
    const code = await sealedCode();
    vi.useFakeTimers({ now: Date.now() + 11 * 60 * 1000 });

    await expect(exchange(code, VERIFIER)).rejects.toMatchObject({
      status: 400,
    });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('sends the credentials with Basic auth and a JSON body', async () => {
    vi.mocked(fetch).mockResolvedValue(
      jsonResponse({ access_token: 'ntn_x', token_type: 'bearer' }),
    );

    await exchange(await sealedCode(), VERIFIER);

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

    const error = await exchange(await sealedCode(), VERIFIER).catch(
      (error: unknown) => error,
    );

    expect(error).toBeInstanceOf(HttpException);
    expect((error as HttpException).getStatus()).toBe(400);
    expect((error as HttpException).getResponse()).toEqual({
      error: 'invalid_grant',
      error_description: 'Invalid code.',
      requestId: 'req-1',
    });
  });

  it('refreshes a token without a verifier', async () => {
    const token = { access_token: 'ntn_x', token_type: 'bearer' };
    vi.mocked(fetch).mockResolvedValue(jsonResponse(token));

    await expect(
      adapter.exchangeToken(
        { grant_type: 'refresh_token', refresh_token: 'refresh-1' },
        REDIRECT_URI,
      ),
    ).resolves.toEqual(token);
  });
});
