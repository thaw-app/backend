import { hash } from 'node:crypto';
import { BadRequestException, HttpStatus, Injectable } from '@nestjs/common';
import { EncryptJWT, jwtDecrypt } from 'jose';
import { OAuthException } from '@/common';
import { NOTION_API_URL, NOTION_VERSION, SEALED_TOKEN_TTL } from '@/config';
import type { TokenRequestDto } from '@/oauth/dto';
import type {
  NotionTokenResponse,
  OAuthProviderConfig,
  TokenError,
} from '@/oauth/interfaces';
import { BaseAdapter } from './base.adapter.js';

interface Sealed {
  value: string;
  challenge: string;
}

type SealedAudience = 'state' | 'code';

const INVALID_CODE = {
  error: 'invalid_grant',
  error_description: 'The code is invalid, expired or not yours.',
};

@Injectable()
export class NotionAdapter extends BaseAdapter<NotionTokenResponse> {
  protected readonly provider: OAuthProviderConfig = {
    authorizeParams: { owner: 'user' },
    authorizeUrl: `${NOTION_API_URL}/oauth/authorize`,
    envPrefix: 'NOTION',
    name: 'Notion',
    pkce: false,
    tokenUrl: `${NOTION_API_URL}/oauth/token`,
  };

  override async getAuthorizeUrl(
    state: string,
    redirectURI: string,
    challenge: string,
  ): Promise<string> {
    const sealedState = await this.seal('state', state, challenge);

    return super.getAuthorizeUrl(sealedState, redirectURI, challenge);
  }

  override async getCallbackQuery(query: Record<string, string>) {
    const opened = await this.open('state', query.state ?? '');
    if (!opened) {
      throw new BadRequestException('The sign-in expired or is invalid.');
    }

    const { value: state, challenge } = opened;

    if (!query.code) {
      return { ...query, state }; // Cancelled or missing code
    }

    const code = await this.seal('code', query.code, challenge);
    return { ...query, state, code };
  }

  override async exchangeToken(request: TokenRequestDto, redirectURI: string) {
    if (request.grant_type === 'refresh_token') {
      return super.exchangeToken(request, redirectURI);
    }

    const opened = await this.open('code', request.code);
    const challenge = hash('sha256', request.code_verifier, 'base64url');

    if (opened?.challenge !== challenge) {
      throw new OAuthException(INVALID_CODE, HttpStatus.BAD_REQUEST);
    }

    return super.exchangeToken({ ...request, code: opened.value }, redirectURI);
  }

  protected override getTokenRequest(tokenBody: Record<string, string>) {
    const credentials = Buffer.from(
      `${this.getEnv('CLIENT_ID')}:${this.getEnv('CLIENT_SECRET')}`,
    ).toString('base64');

    return {
      headers: {
        Authorization: `Basic ${credentials}`,
        'Notion-Version': NOTION_VERSION,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(tokenBody),
    };
  }

  protected override getTokenError({
    code,
    message,
    request_id: requestId,
  }: Record<string, unknown>): TokenError {
    return { error: code, error_description: message, requestId };
  }

  private seal(audience: SealedAudience, value: string, challenge: string) {
    return new EncryptJWT({ value, challenge })
      .setProtectedHeader({ alg: 'dir', enc: 'A256GCM' })
      .setAudience(audience)
      .setExpirationTime(SEALED_TOKEN_TTL)
      .encrypt(this.getKey());
  }

  private async open(audience: SealedAudience, token: string) {
    const options = { audience, requiredClaims: ['exp'] };
    return jwtDecrypt<Sealed>(token, this.getKey(), options)
      .then(({ payload }) => payload)
      .catch(() => null);
  }

  private getKey(): Uint8Array {
    const key = this.configService.getOrThrow('NOTION_ENCRYPTION_KEY', {
      infer: true,
    });
    return hash('sha256', key, 'buffer');
  }
}
