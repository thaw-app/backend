import { createHash } from 'node:crypto';
import { type INestApplication, Logger } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';

const APP_URL = 'https://api.example.com';
const CALLBACK_URL = `${APP_URL}/floe/oauth/callback`;
const CHALLENGE = 'c'.repeat(43);

const env = {
  APP_URL,
  GITHUB_CLIENT_ID: 'github-id',
  GITHUB_CLIENT_SECRET: 'github-secret',
  LINEAR_CLIENT_ID: 'linear-id',
  LINEAR_CLIENT_SECRET: 'linear-secret',
  NOTION_CLIENT_ID: 'notion-id',
  NOTION_CLIENT_SECRET: 'notion-secret',
  NOTION_ENCRYPTION_KEY: 'k'.repeat(32),
};

describe('App (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    Logger.overrideLogger(false);
    for (const [key, value] of Object.entries(env)) vi.stubEnv(key, value);

    const { AppModule } = await import('../src/app.module.js');
    const { setupApp } = await import('../src/app.setup.js');

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    setupApp(app);
    await app.init();
  });

  afterAll(async () => {
    vi.unstubAllEnvs();
    await app.close();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('GET /health', () => {
    it('reports ok', async () => {
      const response = await request(app.getHttpServer()).get('/health');

      expect(response.status).toBe(200);
      expect(response.body.status).toBe('ok');
    });
  });

  describe('GET /v1/floe/oauth/:provider/authorize', () => {
    it('redirects to the provider', async () => {
      const response = await request(app.getHttpServer())
        .get('/v1/floe/oauth/github/authorize')
        .query({ state: 'state-1', code_challenge: CHALLENGE });

      expect(response.status).toBe(302);
      expect(response.headers['cache-control']).toBe('no-store');

      const location = new URL(response.headers.location);
      expect(location.origin + location.pathname).toBe(
        'https://github.com/login/oauth/authorize',
      );
      expect(location.searchParams.get('client_id')).toBe('github-id');
      expect(location.searchParams.get('redirect_uri')).toBe(
        `${CALLBACK_URL}/github`,
      );
      expect(location.searchParams.get('state')).toBe('state-1');
      expect(location.searchParams.get('code_challenge')).toBe(CHALLENGE);
    });

    it('is not served without a version', async () => {
      const response = await request(app.getHttpServer())
        .get('/floe/oauth/github/authorize')
        .query({ state: 'state-1', code_challenge: CHALLENGE });

      expect(response.status).toBe(404);
    });

    it('requires a state', async () => {
      const response = await request(app.getHttpServer())
        .get('/v1/floe/oauth/github/authorize')
        .query({ code_challenge: CHALLENGE });

      expect(response.status).toBe(400);
      expect(response.body).toEqual({
        error: 'invalid_request',
        error_description: expect.stringContaining('state'),
        requestId: 'No request ID provided',
      });
    });

    it('requires a code challenge', async () => {
      const response = await request(app.getHttpServer())
        .get('/v1/floe/oauth/github/authorize')
        .query({ state: 'state-1' });

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('invalid_request');
      expect(response.body.error_description).toContain('code_challenge');
    });

    it('lists every invalid field in the error', async () => {
      const response = await request(app.getHttpServer()).get(
        '/v1/floe/oauth/github/authorize',
      );

      expect(response.status).toBe(400);
      expect(response.body.error_description).toBe(
        'state: Invalid input: expected string, received undefined; code_challenge: Invalid input: expected string, received undefined',
      );
    });

    it('rejects a malformed code challenge', async () => {
      const response = await request(app.getHttpServer())
        .get('/v1/floe/oauth/github/authorize')
        .query({ state: 'state-1', code_challenge: 'short' });

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('invalid_request');
    });

    it('rejects an unknown provider', async () => {
      const response = await request(app.getHttpServer())
        .get('/v1/floe/oauth/gitlab/authorize')
        .query({ state: 'state-1', code_challenge: CHALLENGE });

      expect(response.status).toBe(404);
      expect(response.body.error).toBe('invalid_request');
    });
  });

  describe('GET /floe/oauth/callback/:provider', () => {
    it.each(['github', 'linear'])(
      'redirects to Floe with the query from %s',
      async (provider) => {
        const response = await request(app.getHttpServer())
          .get(`/floe/oauth/callback/${provider}`)
          .query({ code: 'code-1', state: 'state-1' });

        expect(response.status).toBe(302);
        expect(response.headers['cache-control']).toBe('no-store');
        expect(response.headers.location).toBe(
          'floe://oauth/callback?code=code-1&state=state-1',
        );
      },
    );

    it('forwards provider errors to Floe', async () => {
      const response = await request(app.getHttpServer())
        .get('/floe/oauth/callback/github')
        .query({ error: 'access_denied', state: 'state-1' });

      expect(response.headers.location).toBe(
        'floe://oauth/callback?error=access_denied&state=state-1',
      );
    });

    it('rejects a repeated parameter', async () => {
      const response = await request(app.getHttpServer()).get(
        '/floe/oauth/callback/github?code=code-1&code=code-2&state=state-1',
      );

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('invalid_request');
      expect(response.body.error_description).toContain('code');
    });

    it('rejects an unknown provider', async () => {
      const response = await request(app.getHttpServer())
        .get('/floe/oauth/callback/gitlab')
        .query({ code: 'code-1', state: 'state-1' });

      expect(response.status).toBe(404);
      expect(response.headers.location).toBeUndefined();
    });
  });

  describe('Notion sign-in', () => {
    it('does not send Floe a code whose state it cannot open', async () => {
      const response = await request(app.getHttpServer())
        .get('/floe/oauth/callback/notion')
        .query({ code: 'code-1', state: 'state-1' });

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('invalid_request');
      expect(response.headers.location).toBeUndefined();
    });

    it('only redeems the code for the client that started it', async () => {
      const server = app.getHttpServer();
      const verifier = 'v'.repeat(43);
      const token = { access_token: 'ntn_x', token_type: 'bearer' };
      const fetchSpy = vi
        .spyOn(globalThis, 'fetch')
        .mockResolvedValue(Response.json(token));

      const authorize = await request(server)
        .get('/v1/floe/oauth/notion/authorize')
        .query({
          state: 'state-1',
          code_challenge: createHash('sha256')
            .update(verifier)
            .digest('base64url'),
        });
      const notionURL = new URL(authorize.headers.location);

      const redirectURI = `${CALLBACK_URL}/notion`;
      expect(notionURL.searchParams.get('redirect_uri')).toBe(redirectURI);

      const callback = await request(server)
        .get('/floe/oauth/callback/notion')
        .query({
          code: 'code-1',
          state: notionURL.searchParams.get('state'),
        });
      const floeURL = new URL(callback.headers.location);
      const code = floeURL.searchParams.get('code');
      expect(floeURL.searchParams.get('state')).toBe('state-1');
      expect(code).not.toBe('code-1');

      const redeem = (code_verifier: string) =>
        request(server)
          .post('/v1/floe/oauth/notion/token')
          .send({ grant_type: 'authorization_code', code, code_verifier });

      const stolen = await redeem('x'.repeat(43));
      expect(stolen.status).toBe(400);
      expect(stolen.body.error).toBe('invalid_grant');
      expect(fetchSpy).not.toHaveBeenCalled();

      const own = await redeem(verifier);
      expect(own.status).toBe(200);
      expect(own.body).toEqual(token);
      expect(JSON.parse(fetchSpy.mock.calls[0][1]?.body as string)).toEqual({
        grant_type: 'authorization_code',
        code: 'code-1',
        redirect_uri: redirectURI,
      });
    });
  });

  describe('POST /v1/floe/oauth/:provider/token', () => {
    it('returns the provider token', async () => {
      const token = { access_token: 'lin_x', token_type: 'Bearer' };
      vi.spyOn(globalThis, 'fetch').mockResolvedValue(Response.json(token));

      const response = await request(app.getHttpServer())
        .post('/v1/floe/oauth/linear/token')
        .send({ grant_type: 'refresh_token', refresh_token: 'refresh-1' });

      expect(response.status).toBe(200);
      expect(response.headers['cache-control']).toBe('no-store');
      expect(response.body).toEqual(token);
    });

    it('accepts a form body', async () => {
      const token = { access_token: 'lin_x', token_type: 'Bearer' };
      vi.spyOn(globalThis, 'fetch').mockResolvedValue(Response.json(token));

      const response = await request(app.getHttpServer())
        .post('/v1/floe/oauth/linear/token')
        .type('form')
        .send({ grant_type: 'refresh_token', refresh_token: 'refresh-1' });

      expect(response.status).toBe(200);
    });

    it('rejects an invalid body', async () => {
      const fetchSpy = vi.spyOn(globalThis, 'fetch');

      const response = await request(app.getHttpServer())
        .post('/v1/floe/oauth/github/token')
        .send({ grant_type: 'password' });

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('invalid_request');
      expect(fetchSpy).not.toHaveBeenCalled();
    });

    it('requires a code verifier without calling the provider', async () => {
      const fetchSpy = vi.spyOn(globalThis, 'fetch');

      const response = await request(app.getHttpServer())
        .post('/v1/floe/oauth/github/token')
        .send({ grant_type: 'authorization_code', code: 'code-1' });

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('invalid_request');
      expect(response.body.error_description).toContain('code_verifier');
      expect(fetchSpy).not.toHaveBeenCalled();
    });

    it('passes provider errors through', async () => {
      vi.spyOn(globalThis, 'fetch').mockResolvedValue(
        Response.json({
          error: 'bad_verification_code',
          error_description: 'The code passed is incorrect or expired.',
        }),
      );

      const response = await request(app.getHttpServer())
        .post('/v1/floe/oauth/github/token')
        .send({
          grant_type: 'authorization_code',
          code: 'code-1',
          code_verifier: 'v'.repeat(43),
        });

      expect(response.status).toBe(400);
      expect(response.body).toEqual({
        error: 'bad_verification_code',
        error_description: 'The code passed is incorrect or expired.',
        requestId: 'No request ID provided',
      });
    });

    it('maps a provider outage to server_error', async () => {
      vi.spyOn(globalThis, 'fetch').mockResolvedValue(
        new Response('<html>Service Unavailable</html>', { status: 503 }),
      );

      const response = await request(app.getHttpServer())
        .post('/v1/floe/oauth/notion/token')
        .send({ grant_type: 'refresh_token', refresh_token: 'refresh-1' });

      expect(response.status).toBe(503);
      expect(response.body).toEqual({
        error: 'server_error',
        error_description: 'No description provided',
        requestId: 'No request ID provided',
      });
    });
  });
});
