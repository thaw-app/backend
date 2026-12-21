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
      expect(location.searchParams.get('redirect_uri')).toBe(CALLBACK_URL);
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

  describe('GET /floe/oauth/callback', () => {
    it('redirects to Floe with the provider query', async () => {
      const response = await request(app.getHttpServer())
        .get('/floe/oauth/callback')
        .query({ code: 'code-1', state: 'state-1' });

      expect(response.status).toBe(302);
      expect(response.headers['cache-control']).toBe('no-store');
      expect(response.headers.location).toBe(
        'floe://oauth/callback?code=code-1&state=state-1',
      );
    });

    it('forwards provider errors to Floe', async () => {
      const response = await request(app.getHttpServer())
        .get('/floe/oauth/callback')
        .query({ error: 'access_denied', state: 'state-1' });

      expect(response.headers.location).toBe(
        'floe://oauth/callback?error=access_denied&state=state-1',
      );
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
