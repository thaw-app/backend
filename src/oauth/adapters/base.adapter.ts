import {
  BadGatewayException,
  HttpStatus,
  Injectable,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OAuthException } from '@/common';
import { type Env, TOKEN_REQUEST_TIMEOUT_MS } from '@/config';
import { type TokenRequestDto, tokenResponseSchema } from '@/oauth/dto';
import type {
  OAuthAdapter,
  OAuthProviderConfig,
  OAuthTokenResponse,
  TokenError,
} from '@/oauth/interfaces';

@Injectable()
export abstract class BaseAdapter<T extends OAuthTokenResponse>
  implements OAuthAdapter
{
  protected abstract readonly provider: OAuthProviderConfig;

  private readonly logger = new Logger(this.constructor.name);

  constructor(protected readonly configService: ConfigService<Env>) {}

  async getAuthorizeUrl(
    state: string,
    redirectURI: string,
    codeChallenge: string,
  ): Promise<string> {
    const { authorizeUrl, authorizeParams, pkce } = this.provider;
    const params = new URLSearchParams({
      ...authorizeParams,
      response_type: 'code',
      client_id: this.getEnv('CLIENT_ID'),
      redirect_uri: redirectURI,
      state,
    });

    if (pkce) {
      params.append('code_challenge', codeChallenge);
      params.append('code_challenge_method', 'S256');
    }

    return `${authorizeUrl}?${params}`;
  }

  async getCallbackQuery(query: Record<string, string>) {
    return query;
  }

  async exchangeToken(
    request: TokenRequestDto,
    redirectURI: string,
  ): Promise<T> {
    const { ok, status, data } = await this.requestToken(request, redirectURI);

    if (ok && tokenResponseSchema.safeParse(data).success) {
      return data as T;
    }

    if (ok && !data?.error) {
      throw new BadGatewayException(
        `Unexpected response from ${this.provider.name}`,
      );
    }

    // GitHub answers with a 200 status even for errors, so we treat it as BAD_REQUEST if ok is true and there's an error.
    const errorStatus = ok ? HttpStatus.BAD_REQUEST : status;
    const details = this.getTokenError(data ?? {});

    this.logger.warn({
      grant: request.grant_type,
      status: errorStatus,
      ...details,
    });
    throw new OAuthException(details, errorStatus);
  }

  private async requestToken(
    tokenRequestDto: TokenRequestDto,
    redirectURI: string,
  ) {
    const { name, tokenUrl } = this.provider;
    const tokenBody = this.getTokenBody(tokenRequestDto, redirectURI);
    const request = this.getTokenRequest(tokenBody);

    const response = await fetch(tokenUrl, {
      ...request,
      method: 'POST',
      signal: AbortSignal.timeout(TOKEN_REQUEST_TIMEOUT_MS),
    }).catch((error: unknown) => {
      this.logger.error(`Failed to request token from ${name}`, error);
      throw new BadGatewayException(`Could not reach ${name}`, {
        cause: error,
      });
    });
    const { ok, status } = response;
    const data: Record<string, unknown> | null = await response
      .json()
      .catch(() => null);

    return { ok, status, data };
  }

  protected getTokenError({
    error,
    error_description,
    request_id: requestId,
  }: Record<string, unknown>): TokenError {
    return { error, error_description, requestId };
  }

  private getTokenBody(tokenRequestDto: TokenRequestDto, redirectURI: string) {
    if (tokenRequestDto.grant_type === 'refresh_token') {
      return tokenRequestDto;
    }

    const { code_verifier, ...body } = tokenRequestDto;
    const tokenBody = { ...body, redirect_uri: redirectURI };

    return this.provider.pkce ? { ...tokenBody, code_verifier } : tokenBody;
  }

  protected getTokenRequest(tokenBody: Record<string, string>): RequestInit {
    return {
      headers: { Accept: 'application/json' },
      body: new URLSearchParams({
        ...tokenBody,
        client_id: this.getEnv('CLIENT_ID'),
        client_secret: this.getEnv('CLIENT_SECRET'),
      }),
    };
  }

  protected getEnv(key: 'CLIENT_ID' | 'CLIENT_SECRET'): string {
    const { envPrefix } = this.provider;
    return this.configService.getOrThrow(`${envPrefix}_${key}`, {
      infer: true,
    });
  }
}
