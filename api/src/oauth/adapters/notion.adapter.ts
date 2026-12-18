import { HttpException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NOTION_API_URL } from '@/config';
import { TokenRequestDto } from '@/oauth/dto';
import { NotionTokenResponse, OAuthAdapter } from '@/oauth/interfaces';

@Injectable()
export class NotionAdapter implements OAuthAdapter {
  constructor(private readonly configService: ConfigService) {}

  getAuthorizeUrl(state: string, redirectURI: string): string {
    const params = new URLSearchParams({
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
    const response = await fetch(`${NOTION_API_URL}/oauth/token`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Authorization: `Basic ${this.getCredentials()}`,
      },
      body: new URLSearchParams(
        this.getTokenBody(tokenRequestDto, redirectURI),
      ),
    });

    const { ok, status } = response;
    const data = await response.json();
    if (!ok) {
      throw new HttpException(data, status);
    }
    return data;
  }

  private getTokenBody(tokenRequestDto: TokenRequestDto, redirectUri: string) {
    if (tokenRequestDto.grant_type === 'refresh_token') return tokenRequestDto;

    return { ...tokenRequestDto, redirect_uri: redirectUri };
  }

  private getCredentials() {
    const clientId = this.configService.getOrThrow<string>('NOTION_CLIENT_ID');
    const clientSecret = this.configService.getOrThrow<string>(
      'NOTION_CLIENT_SECRET',
    );
    return Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
  }
}
