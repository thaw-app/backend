import {
  BadGatewayException,
  BadRequestException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { TokenRequestDto } from '@/oauth/dto';
import type {
  OAuthAdapter,
  OAuthProviderConfig,
  OAuthTokenResponse,
} from '@/oauth/interfaces';

@Injectable()
export abstract class BaseAdapter<T extends OAuthTokenResponse>
  implements OAuthAdapter
{
  protected abstract readonly provider: OAuthProviderConfig;

  private readonly logger = new Logger(this.constructor.name);

  constructor(private readonly configService: ConfigService) {}

  getAuthorizeUrl(
    state: string,
    redirectURI: string,
    codeChallenge?: string,
  ): string {
    const { authorizeUrl, authorizeParams, pkce } = this.provider;
    const params = new URLSearchParams({
      ...authorizeParams,
      response_type: 'code',
      client_id: this.getEnv('CLIENT_ID'),
      redirect_uri: redirectURI,
      state,
    });

    if (pkce) {
      if (!codeChallenge) {
        throw new BadRequestException('Code challenge is required for PKCE');
      }
      params.append('code_challenge', codeChallenge);
      params.append('code_challenge_method', 'S256');
    }

    return `${authorizeUrl}?${params.toString()}`;
  }

  async exchangeToken(
    tokenRequestDto: TokenRequestDto,
    redirectURI: string,
  ): Promise<T> {
    const { ok, status, data } = await this.requestToken(
      tokenRequestDto,
      redirectURI,
    );

    if (ok && !data.error) return data;

    const errorStatus = ok ? HttpStatus.BAD_REQUEST : status;
    const { error, request_id: requestId } = data;
    this.logger.warn({
      grant: tokenRequestDto.grant_type,
      status,
      error,
      requestId,
    });
    throw new HttpException(data, errorStatus);
  }

  private async requestToken(
    tokenRequestDto: TokenRequestDto,
    redirectURI: string,
  ) {
    const { name, tokenUrl } = this.provider;
    const request = this.getTokenRequest(tokenRequestDto, redirectURI);

    try {
      const response = await fetch(tokenUrl, request);
      const { ok, status } = response;
      const data = await response.json();

      return { ok, status, data };
    } catch (error) {
      this.logger.error(`Failed to request token from ${name}`, error);
      throw new BadGatewayException(`Could not reach ${name}`, {
        cause: error,
      });
    }
  }

  private getTokenBody(tokenRequestDto: TokenRequestDto, redirectUri: string) {
    if (tokenRequestDto.grant_type === 'refresh_token') return tokenRequestDto;

    const { code_verifier, ...body } = tokenRequestDto;
    return {
      ...body,
      redirect_uri: redirectUri,
      ...(this.provider.pkce && code_verifier && { code_verifier }),
    };
  }

  private getTokenRequest(
    tokenRequestDto: TokenRequestDto,
    redirectURI: string,
  ) {
    const { tokenHeaders, credentialsIn } = this.provider;
    const headers = new Headers(tokenHeaders);
    const body = new URLSearchParams(
      this.getTokenBody(tokenRequestDto, redirectURI),
    );

    if (credentialsIn === 'body') {
      body.set('client_id', this.getEnv('CLIENT_ID'));
      body.set('client_secret', this.getEnv('CLIENT_SECRET'));
    } else {
      headers.set('Authorization', `Basic ${this.getCredentials()}`);
    }

    headers.set('Content-Type', 'application/x-www-form-urlencoded');

    return {
      method: 'POST',
      headers,
      body,
      signal: AbortSignal.timeout(10_000),
    };
  }

  private getCredentials(): string {
    return Buffer.from(
      `${this.getEnv('CLIENT_ID')}:${this.getEnv('CLIENT_SECRET')}`,
    ).toString('base64');
  }

  protected getEnv(key: string): string {
    return this.configService.getOrThrow<string>(
      `${this.provider.envPrefix}_${key}`,
    );
  }
}
