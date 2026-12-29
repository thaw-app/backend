import { envSchema } from './env.js';

const env = {
  APP_URL: 'https://api.example.com',
  NOTION_CLIENT_ID: 'notion-id',
  NOTION_CLIENT_SECRET: 'notion-secret',
  NOTION_ENCRYPTION_KEY: 'k'.repeat(32),
  LINEAR_CLIENT_ID: 'linear-id',
  LINEAR_CLIENT_SECRET: 'linear-secret',
  GITHUB_CLIENT_ID: 'github-id',
  GITHUB_CLIENT_SECRET: 'github-secret',
};

const failedKeys = (input: Record<string, string>) =>
  envSchema.safeParse(input).error?.issues.map(({ path }) => path.join('.'));

describe('envSchema', () => {
  it('names the variable that is missing', () => {
    const { LINEAR_CLIENT_ID: _, ...incomplete } = env;

    expect(failedKeys(incomplete)).toEqual(['LINEAR_CLIENT_ID']);
  });

  it('rejects a Notion encryption key under 32 characters', () => {
    expect(
      failedKeys({ ...env, NOTION_ENCRYPTION_KEY: 'k'.repeat(31) }),
    ).toEqual(['NOTION_ENCRYPTION_KEY']);
  });

  it('removes trailing slashes from the app URL', () => {
    const parsed = envSchema.parse({
      ...env,
      APP_URL: 'https://api.example.com//',
    });

    expect(parsed.APP_URL).toBe('https://api.example.com');
  });
});
