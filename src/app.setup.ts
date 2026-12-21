import {
  type INestApplication,
  StandardSchemaValidationPipe,
  VersioningType,
} from '@nestjs/common';

export function setupApp(app: INestApplication) {
  app.enableVersioning({
    type: VersioningType.URI,
  });
  app.useGlobalPipes(new StandardSchemaValidationPipe());
}
