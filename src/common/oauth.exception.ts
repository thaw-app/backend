import { HttpException } from '@nestjs/common';
import type { TokenError } from '@/oauth/interfaces';

// The following material was used as reference
// node-oauth2-server, lib/errors/
// https://github.com/node-oauth/node-oauth2-server/tree/master/lib/errors
// RFC 6749, section 5.2 (error response)
// https://www.rfc-editor.org/rfc/rfc6749#section-5.2
// NestJS exception filters
// https://docs.nestjs.com/exception-filters

export class OAuthException extends HttpException {
  constructor(details: Partial<TokenError>, status: number) {
    super(
      {
        error:
          details.error ?? (status >= 500 ? 'server_error' : 'invalid_request'),
        error_description:
          details.error_description ?? 'No description provided',
        requestId: details.requestId ?? 'No request ID provided',
      },
      status,
    );
  }
}
