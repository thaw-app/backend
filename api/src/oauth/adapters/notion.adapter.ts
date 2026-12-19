import {
  BadGatewayException,
  HttpException,
  Injectable,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NOTION_API_URL } from '@/config';
import type { TokenRequestDto } from '@/oauth/dto';
import type { NotionTokenResponse, OAuthAdapter } from '@/oauth/interfaces';

@Injectable()
export class NotionAdapter implements OAuthAdapter {
  private readonly logger = new Logger(NotionAdapter.name);

  constructor(private readonly configService: ConfigService) {}

  getAuthorizeUrl(state: string, redirectURI: string): string {
    const params = new URLSearchParams({
      owner: 'user',
      response_type: 'code',
      client_id: this.configService.getOrThrow<string>('NOTION_CLIENT_ID'),
      redirect_uri: redirectURI,
      state,
    });

    return `${NOTION_API_URL}/oauth/authorize?${params}`;
  }

  async exchangeToken(
    tokenRequestDto: TokenRequestDto,
    redirectURI: string,
  ): Promise<NotionTokenResponse> {
    const { ok, status, data } = await this.requestToken(
      tokenRequestDto,
      redirectURI,
    );
    if (!ok) {
      const { error, request_id: requestId } = data;
      this.logger.warn({
        grant: tokenRequestDto.grant_type,
        status,
        error,
        requestId,
      });
      throw new HttpException(data, status);
    }
    return data;
  }

  private async requestToken(
    tokenRequestDto: TokenRequestDto,
    redirectURI: string,
  ) {
    try {
      const response = await fetch(`${NOTION_API_URL}/oauth/token`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'Notion-Version': '2026-12-01',
          Authorization: `Basic ${this.getCredentials()}`,
        },
        body: new URLSearchParams(
          this.getTokenBody(tokenRequestDto, redirectURI),
        ),
        signal: AbortSignal.timeout(10_000), // Handle request timeout after 10 seconds
      });
      const { ok, status } = response;
      const data = await response.json();
      return { ok, status, data };
    } catch (error) {
      this.logger.error('Failed to request token from Notion', error);
      throw new BadGatewayException('Could not reach Notion', { cause: error });
    }
  }

  private getTokenBody(tokenRequestDto: TokenRequestDto, redirectUri: string) {
    if (tokenRequestDto.grant_type === 'refresh_token') return tokenRequestDto;

    const { grant_type, code } = tokenRequestDto;
    return { grant_type, code, redirect_uri: redirectUri };
  }

  private getCredentials() {
    const clientId = this.configService.getOrThrow<string>('NOTION_CLIENT_ID');
    const clientSecret = this.configService.getOrThrow<string>(
      'NOTION_CLIENT_SECRET',
    );
    return Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
  }
}
