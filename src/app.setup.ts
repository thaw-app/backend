import {
  HttpStatus,
  type INestApplication,
  StandardSchemaValidationPipe,
  VersioningType,
} from '@nestjs/common';
import { OAuthException } from '@/common';

export function setupApp(app: INestApplication) {
  app.enableVersioning({
    type: VersioningType.URI,
  });
  // LLM Generated Global Pipes for Validation
  app.useGlobalPipes(
    new StandardSchemaValidationPipe({
      exceptionFactory: (issues) =>
        new OAuthException(
          {
            error_description: issues
              .map(({ path, message }) =>
                path?.length
                  ? `${path
                      .map((segment) =>
                        typeof segment === 'object' ? segment.key : segment,
                      )
                      .join('.')}: ${message}`
                  : message,
              )
              .join('; '),
          },
          HttpStatus.BAD_REQUEST,
        ),
    }),
  );
}
