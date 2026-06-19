import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';

export class UploadCalcRequest {
  @ApiPropertyOptional({ description: 'Lead previamente criado a vincular ao cálculo' })
  @IsOptional()
  @IsString()
  leadId?: string;
}
