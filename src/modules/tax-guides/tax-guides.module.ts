import { Module } from '@nestjs/common';
import { SerproHttp } from '@modules/tax-guides/resource/client/serpro-http';
import { SerproClient } from '@modules/tax-guides/resource/client/serpro.client';
import { TaxGuidesController } from '@modules/tax-guides/resource/tax-guides.controller';
import { TaxGuidesService } from '@modules/tax-guides/service/tax-guides.service';

@Module({
  controllers: [TaxGuidesController],
  providers: [TaxGuidesService, SerproClient, SerproHttp],
})
export class TaxGuidesModule {}
