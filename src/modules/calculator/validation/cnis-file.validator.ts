import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InvalidFileException } from '@modules/calculator/exception/invalid-file.exception';
import { BYTES_PER_MB, UPLOAD_LIMITS } from '@modules/calculator/constants/calculator.constants';

const SIGNATURE_LENGTH = 5;

@Injectable()
export class CnisFileValidator {
  constructor(private readonly config: ConfigService) {}

  validar(file?: Express.Multer.File): void {
    if (
      !file ||
      !this.temMimeAceito(file) ||
      !this.temAssinaturaPdf(file) ||
      this.excedeTamanho(file)
    ) {
      throw new InvalidFileException();
    }
  }

  private temMimeAceito(file: Express.Multer.File): boolean {
    return UPLOAD_LIMITS.acceptedMimes.includes(file.mimetype);
  }

  private temAssinaturaPdf(file: Express.Multer.File): boolean {
    return (
      file.buffer
        ?.subarray(0, SIGNATURE_LENGTH)
        .toString('latin1')
        .startsWith(UPLOAD_LIMITS.signature) ?? false
    );
  }

  private excedeTamanho(file: Express.Multer.File): boolean {
    const maxMb = this.config.get<number>('CNIS_MAX_FILE_MB') ?? UPLOAD_LIMITS.defaultMaxMb;
    return file.size > maxMb * BYTES_PER_MB;
  }
}
