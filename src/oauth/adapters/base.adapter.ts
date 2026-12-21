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

    if (ok && data?.access_token) return data;

    if (ok && !data?.error) {
      throw new BadGatewayException(
        `Unexpected response from ${this.provider.name}`,
      );
    }

    const errorStatus = ok ? HttpStatus.BAD_REQUEST : status;
    const { error, error_description, request_id: requestId } = data ?? {};
    const details = { error, error_description, requestId };

    this.logger.warn({
      grant: tokenRequestDto.grant_type,
      status: errorStatus,
      ...details,
    });
    throw new HttpException(details, errorStatus);
  }

  private async requestToken(
    tokenRequestDto: TokenRequestDto,
    redirectURI: string,
  ) {
    const { name, tokenUrl } = this.provider;
    const tokenBody = this.getTokenBody(tokenRequestDto, redirectURI);
    const request = this.getTokenRequest(tokenBody);

    try {
      const response = await fetch(tokenUrl, {
        ...request,
        method: 'POST',
        signal: AbortSignal.timeout(10_000),
      });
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

  private getTokenBody(tokenRequestDto: TokenRequestDto, redirectURI: string) {
    if (tokenRequestDto.grant_type === 'refresh_token') return tokenRequestDto;

    const { pkce } = this.provider;
    const { code_verifier, ...body } = tokenRequestDto;

    if(pkce && !code_verifier) {
      throw new BadRequestException('Code verifier is required for PKCE');
    }

    return {
      ...body,
      redirect_uri: redirectURI,
      ...(pkce && { code_verifier }),
    };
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

  protected getEnv(key: string): string {
    return this.configService.getOrThrow<string>(
      `${this.provider.envPrefix}_${key}`,
    );
  }
}
