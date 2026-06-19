import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEmail, IsOptional } from 'class-validator';

export class ContactLeadRequest {
  @ApiPropertyOptional({ description: 'E-mail opcional para envio do relatório (V8)' })
  @IsOptional()
  @IsEmail()
  email?: string;
}
