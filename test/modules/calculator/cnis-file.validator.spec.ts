import { CnisFileValidator } from '@modules/calculator/validation/cnis-file.validator';
import { InvalidFileException } from '@modules/calculator/exception/invalid-file.exception';

const pdfBuffer = Buffer.from('%PDF-1.7\n%âãÏÓ\n');

const fileOf = (
  buffer: Buffer,
  mimetype = 'application/pdf',
  size = buffer.length,
): Express.Multer.File =>
  ({ buffer, mimetype, size, originalname: 'cnis.pdf', fieldname: 'cnis' }) as Express.Multer.File;

describe('CnisFileValidator', () => {
  let validator: CnisFileValidator;

  beforeEach(() => {
    validator = new CnisFileValidator({ get: jest.fn().mockReturnValue(15) } as never);
  });

  it('validar_arquivoAusente_lancaInvalidFile', () => {
    expect(() => validator.validar(undefined)).toThrow(InvalidFileException);
  });

  it('validar_mimeNaoPdf_lancaInvalidFile', () => {
    expect(() => validator.validar(fileOf(pdfBuffer, 'text/plain'))).toThrow(InvalidFileException);
  });

  it('validar_semAssinaturaPdf_lancaInvalidFile', () => {
    expect(() => validator.validar(fileOf(Buffer.from('NOTPDF')))).toThrow(InvalidFileException);
  });

  it('validar_acimaDoLimite_lancaInvalidFile', () => {
    expect(() => validator.validar(fileOf(pdfBuffer, 'application/pdf', 20 * 1024 * 1024))).toThrow(
      InvalidFileException,
    );
  });

  it('validar_pdfValido_naoLanca', () => {
    expect(() => validator.validar(fileOf(pdfBuffer))).not.toThrow();
  });

  it('validar_octetStreamComAssinaturaPdf_naoLanca', () => {
    // Clients enviam application/octet-stream p/ PDF sem extensão; a assinatura %PDF garante.
    expect(() => validator.validar(fileOf(pdfBuffer, 'application/octet-stream'))).not.toThrow();
  });

  it('validar_octetStreamSemAssinatura_lancaInvalidFile', () => {
    expect(() =>
      validator.validar(fileOf(Buffer.from('NOTPDF'), 'application/octet-stream')),
    ).toThrow(InvalidFileException);
  });
});
