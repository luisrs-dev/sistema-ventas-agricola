import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { getDatabase } from './access/database.js';

@Controller('health')
export class HealthController {
  @Get()
  live() {
    return { status: 'ok' };
  }

  @Get('ready')
  async ready() {
    try {
      await getDatabase().user.count();
      return { status: 'ok' };
    } catch {
      throw new ServiceUnavailableException('Database is unavailable');
    }
  }
}
