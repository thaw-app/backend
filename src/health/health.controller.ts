import { Controller, Get, Header } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  HealthCheck,
  HealthCheckService,
  HealthIndicatorService,
} from '@nestjs/terminus';

@Controller('health')
export class HealthController {
  constructor(
    private readonly health: HealthCheckService,
    private readonly indicator: HealthIndicatorService,
    private readonly configService: ConfigService,
  ) {}

  @Get()
  @Header('Cache-Control', 'no-store') // Prevent caching of health check responses
  @HealthCheck()
  check() {
    const commit =
      this.configService.get<string>('VERCEL_GIT_COMMIT_SHA') ?? 'unknown';

    return this.health.check([
      () => this.indicator.check('version').up({ commit }),
    ]);
  }
}
