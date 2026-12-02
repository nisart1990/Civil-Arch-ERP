import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';

@ApiTags('Health')
@Controller('health')
export class HealthController {
  @Get('live')
  live() {
    return {
      success: true,
      data: {
        status: 'ok',
        service: 'civil-arch-erp-api',
        timestamp: new Date().toISOString(),
      },
    };
  }

  @Get('ready')
  ready() {
    return {
      success: true,
      data: {
        status: 'ready',
        checks: {
          api: 'up',
          database: 'configured',
          redis: 'configured',
        },
      },
    };
  }
}
