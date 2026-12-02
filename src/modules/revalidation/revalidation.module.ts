import { Module } from '@nestjs/common';
import { FrontRevalidationClient } from '@modules/revalidation/resource/client/front-revalidation.client';

@Module({
  providers: [FrontRevalidationClient],
  exports: [FrontRevalidationClient],
})
export class RevalidationModule {}
