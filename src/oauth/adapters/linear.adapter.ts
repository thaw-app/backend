import {
  BadGatewayException,
  BadRequestException,
  HttpException,
  Injectable,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { LINEAR_AUTHORIZE_URL, LINEAR_TOKEN_URL } from '@/config';
import type { TokenRequestDto } from '@/oauth/dto';
import type { LinearTokenResponse, OAuthAdapter } from '@/oauth/interfaces';

@Injectable()
export class LinearAdapter implements OAuthAdapter {
  private readonly logger = new Logger(LinearAdapter.name);

  constructor(private readonly configService: ConfigService) {}

  getAuthorizeUrl(
    state: string,
    redirectUri: string,
    codeChallenge?: string,
  ): string {
    if (!codeChallenge) {
      throw new BadRequestException('code_challenge is required');
    }

    const params = new URLSearchParams({
      response_type: 'code',
      client_id: this.configService.getOrThrow<string>('LINEAR_CLIENT_ID'),
      redirect_uri: redirectUri,
      scope: 'read,write',
      state,
      code_challenge: codeChallenge,
      code_challenge_method: 'S256',
    });

    return `${LINEAR_AUTHORIZE_URL}?${params.toString()}`;
  }

  async exchangeToken(
    tokenRequestDto: TokenRequestDto,
    redirectUri: string,
  ): Promise<LinearTokenResponse> {
    const { ok, status, data } = await this.requestToken(
      tokenRequestDto,
      redirectUri,
    );
    if (!ok) {
      this.logger.warn({
        grant: tokenRequestDto.grant_type,
        status,
        error: data.error,
      });
      throw new HttpException(data, status);
    }
    return data;
  }

  private async requestToken(
    tokenRequestDto: TokenRequestDto,
    redirectUri: string,
  ) {
    try {
      const response = await fetch(`${LINEAR_TOKEN_URL}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          Authorization: `Basic ${this.getCredentials()}`,
        },
        body: new URLSearchParams(
          this.getTokenBody(tokenRequestDto, redirectUri),
        ),
        signal: AbortSignal.timeout(10_000), // Handle request timeout after 10 seconds
      });

      const { ok, status } = response;
      const data = await response.json();
      return { ok, status, data };
    } catch (error) {
      this.logger.error('Failed to request token from Linear', error);
      throw new BadGatewayException('Could not reach Linear');
    }
  }

  private getTokenBody(tokenRequestDto: TokenRequestDto, redirectUri: string) {
    if (tokenRequestDto.grant_type === 'refresh_token') return tokenRequestDto;

    return { ...tokenRequestDto, redirect_uri: redirectUri };
  }

  private getCredentials() {
    const clientId = this.configService.getOrThrow<string>('LINEAR_CLIENT_ID');
    const clientSecret = this.configService.getOrThrow<string>(
      'LINEAR_CLIENT_SECRET',
    );

    return Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
  }
}
