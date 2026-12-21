import {
  BadGatewayException,
  BadRequestException,
  HttpException,
  Logger,
} from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { GITHUB_TOKEN_URL } from '@/config';
import { GithubAdapter } from './github.adapter.js';
import { LinearAdapter } from './linear.adapter.js';

const REDIRECT_URI = 'https://api.example.com/floe/oauth/callback';
const VERIFIER = 'v'.repeat(43);
const CHALLENGE = 'c'.repeat(43);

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

const lastRequest = () => {
  const [url, init] = vi.mocked(fetch).mock.calls[0];
  return { url, init: init as RequestInit };
};

const caught = async (promise: Promise<unknown>) =>
  promise.then(
    () => {
      throw new Error('Expected the promise to reject');
    },
    (error: unknown) => error,
  );

describe('BaseAdapter (GitHub)', () => {
  const adapter = new GithubAdapter(configService);

  beforeEach(() => {
    vi.spyOn(globalThis, 'fetch');
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('getAuthorizeUrl', () => {
    it('builds the authorize URL with PKCE', () => {
      const url = new URL(
        adapter.getAuthorizeUrl('state-1', REDIRECT_URI, CHALLENGE),
      );

      expect(url.origin + url.pathname).toBe(
        'https://github.com/login/oauth/authorize',
      );
      expect(Object.fromEntries(url.searchParams)).toEqual({
        scope: 'notifications repo project read:org read:user read:packages',
        response_type: 'code',
        client_id: 'github_client_id-value',
        redirect_uri: REDIRECT_URI,
        state: 'state-1',
        code_challenge: CHALLENGE,
        code_challenge_method: 'S256',
      });
    });

    it('requires a code challenge', () => {
      expect(() => adapter.getAuthorizeUrl('state-1', REDIRECT_URI)).toThrow(
        BadRequestException,
      );
    });
  });

  describe('exchangeToken', () => {
    it('sends the code, verifier and credentials as a form', async () => {
      const token = { access_token: 'gho_x', token_type: 'bearer', scope: '' };
      vi.mocked(fetch).mockResolvedValue(jsonResponse(token));

      await expect(
        adapter.exchangeToken(
          {
            grant_type: 'authorization_code',
            code: 'code-1',
            code_verifier: VERIFIER,
          },
          REDIRECT_URI,
        ),
      ).resolves.toEqual(token);

      const { url, init } = lastRequest();
      expect(url).toBe(GITHUB_TOKEN_URL);
      expect(init.method).toBe('POST');
      expect(init.headers).toEqual({ Accept: 'application/json' });
      expect(init.signal).toBeInstanceOf(AbortSignal);
      expect(Object.fromEntries(init.body as URLSearchParams)).toEqual({
        grant_type: 'authorization_code',
        code: 'code-1',
        code_verifier: VERIFIER,
        redirect_uri: REDIRECT_URI,
        client_id: 'github_client_id-value',
        client_secret: 'github_client_secret-value',
      });
    });

    it('requires a code verifier without calling the provider', async () => {
      const error = await caught(
        adapter.exchangeToken(
          { grant_type: 'authorization_code', code: 'code-1' },
          REDIRECT_URI,
        ),
      );

      expect(error).toBeInstanceOf(BadRequestException);
      expect(fetch).not.toHaveBeenCalled();
    });

    it('refreshes without a verifier or redirect URI', async () => {
      vi.mocked(fetch).mockResolvedValue(
        jsonResponse({ access_token: 'new', token_type: 'bearer' }),
      );

      await adapter.exchangeToken(
        { grant_type: 'refresh_token', refresh_token: 'refresh-1' },
        REDIRECT_URI,
      );

      const { init } = lastRequest();
      expect(Object.fromEntries(init.body as URLSearchParams)).toEqual({
        grant_type: 'refresh_token',
        refresh_token: 'refresh-1',
        client_id: 'github_client_id-value',
        client_secret: 'github_client_secret-value',
      });
    });

    it('maps an error in a 200 response to a 400', async () => {
      vi.mocked(fetch).mockResolvedValue(
        jsonResponse({
          error: 'bad_verification_code',
          error_description: 'The code passed is incorrect or expired.',
        }),
      );

      const error = await caught(
        adapter.exchangeToken(
          {
            grant_type: 'authorization_code',
            code: 'code-1',
            code_verifier: VERIFIER,
          },
          REDIRECT_URI,
        ),
      );

      expect(error).toBeInstanceOf(HttpException);
      expect((error as HttpException).getStatus()).toBe(400);
      expect((error as HttpException).getResponse()).toEqual({
        error: 'bad_verification_code',
        error_description: 'The code passed is incorrect or expired.',
        requestId: 'No request ID provided',
      });
    });

    it('rejects a 200 response without a valid token', async () => {
      vi.mocked(fetch).mockResolvedValue(
        jsonResponse({ access_token: 123, token_type: 'bearer' }),
      );

      const error = await caught(
        adapter.exchangeToken(
          { grant_type: 'refresh_token', refresh_token: 'refresh-1' },
          REDIRECT_URI,
        ),
      );

      expect(error).toBeInstanceOf(BadGatewayException);
    });

    it('keeps the status of a failed response', async () => {
      vi.mocked(fetch).mockResolvedValue(
        new Response('<html>Service Unavailable</html>', { status: 503 }),
      );

      const error = await caught(
        adapter.exchangeToken(
          { grant_type: 'refresh_token', refresh_token: 'refresh-1' },
          REDIRECT_URI,
        ),
      );

      expect(error).toBeInstanceOf(HttpException);
      expect((error as HttpException).getStatus()).toBe(503);
    });

    it('keeps a rate limit status with an empty body', async () => {
      vi.mocked(fetch).mockResolvedValue(new Response(null, { status: 429 }));

      const error = await caught(
        adapter.exchangeToken(
          { grant_type: 'refresh_token', refresh_token: 'refresh-1' },
          REDIRECT_URI,
        ),
      );

      expect((error as HttpException).getStatus()).toBe(429);
    });

    it('maps a network failure to a 502', async () => {
      vi.mocked(fetch).mockRejectedValue(new TypeError('fetch failed'));

      const error = await caught(
        adapter.exchangeToken(
          { grant_type: 'refresh_token', refresh_token: 'refresh-1' },
          REDIRECT_URI,
        ),
      );

      expect(error).toBeInstanceOf(BadGatewayException);
    });
  });
});

describe('BaseAdapter (Linear)', () => {
  const adapter = new LinearAdapter(configService);

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('builds the authorize URL with its scope and PKCE', () => {
    const url = new URL(
      adapter.getAuthorizeUrl('state-1', REDIRECT_URI, CHALLENGE),
    );

    expect(url.origin + url.pathname).toBe(
      'https://linear.app/oauth/authorize',
    );
    expect(url.searchParams.get('scope')).toBe('read,write');
    expect(url.searchParams.get('client_id')).toBe('linear_client_id-value');
    expect(url.searchParams.get('code_challenge')).toBe(CHALLENGE);
  });

  it('sends its credentials as a form', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      jsonResponse({ access_token: 'lin_x', token_type: 'Bearer' }),
    );

    await adapter.exchangeToken(
      { grant_type: 'refresh_token', refresh_token: 'refresh-1' },
      REDIRECT_URI,
    );

    const { url, init } = lastRequest();
    expect(url).toBe('https://api.linear.app/oauth/token');
    expect(Object.fromEntries(init.body as URLSearchParams)).toMatchObject({
      client_id: 'linear_client_id-value',
      client_secret: 'linear_client_secret-value',
    });
  });
});
