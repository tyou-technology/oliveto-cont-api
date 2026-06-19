import { ApiProperty } from '@nestjs/swagger';
import { Equals, IsBoolean, IsNotEmpty, IsString } from 'class-validator';

export class CreateCalcLeadRequest {
  @ApiProperty({ description: 'Nome do interessado' })
  @IsString()
  @IsNotEmpty()
  nome: string;

  @ApiProperty({ description: 'Telefone de contato' })
  @IsString()
  @IsNotEmpty()
  telefone: string;

  @ApiProperty({ description: 'Consentimento LGPD — obrigatório true antes do upload' })
  @IsBoolean()
  @Equals(true)
  consentimentoLgpd: boolean;
}
