import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '@common/decorators/public.decorator';

@ApiTags('health')
@Controller('health')
export class HealthController {
  @ApiOperation({ summary: 'Liveness probe (public)' })
  @ApiOkResponse({ description: 'Service is up' })
  @Public()
  @Get()
  check(): { status: string } {
    return { status: 'ok' };
  }
}
