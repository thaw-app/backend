import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Response } from 'express';
import { OAuthException } from './oauth.exception.js';

@Catch()
export class OAuthExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(OAuthExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const error = this.toOAuthException(exception);
    const response = host.switchToHttp().getResponse<Response>();

    response.status(error.getStatus()).json(error.getResponse());
  }

  private toOAuthException(exception: unknown): OAuthException {
    if (exception instanceof OAuthException) {
      return exception;
    }

    if (exception instanceof HttpException) {
      return new OAuthException(
        { error_description: exception.message },
        exception.getStatus(),
      );
    }

    this.logger.error(exception);
    return new OAuthException(
      { error_description: 'Internal server error' },
      HttpStatus.INTERNAL_SERVER_ERROR,
    );
  }
}
