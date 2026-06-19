import { UploadController } from '@modules/calculator/resource/upload.controller';
import { CnisFileValidator } from '@modules/calculator/validation/cnis-file.validator';
import { InvalidFileException } from '@modules/calculator/exception/invalid-file.exception';

const pdfBuffer = Buffer.from('%PDF-1.7\n%âãÏÓ\n');
const txtBuffer = Buffer.from('just some text, not a pdf');

const fileOf = (
  buffer: Buffer,
  mimetype = 'application/pdf',
  size = buffer.length,
): Express.Multer.File =>
  ({ buffer, mimetype, size, originalname: 'cnis.pdf', fieldname: 'cnis' }) as Express.Multer.File;

describe('UploadController', () => {
  let controller: UploadController;
  let queue: { add: jest.Mock };
  let storage: { save: jest.Mock };
  let jobRepo: { create: jest.Mock };
  let config: { get: jest.Mock };

  beforeEach(() => {
    queue = { add: jest.fn() };
    storage = { save: jest.fn().mockResolvedValue('/tmp/job1.pdf') };
    jobRepo = { create: jest.fn().mockResolvedValue({ id: 'job1' }) };
    config = { get: jest.fn().mockReturnValue(15) };
    controller = new UploadController(
      queue as never,
      storage as never,
      jobRepo as never,
      new CnisFileValidator(config as never),
    );
  });

  it('upload_arquivoNaoPdf_lancaInvalidFile', async () => {
    await expect(controller.upload(fileOf(txtBuffer, 'text/plain'), {}, undefined)).rejects.toThrow(
      InvalidFileException,
    );
  });

  it('upload_pdfSemAssinatura_lancaInvalidFile', async () => {
    await expect(controller.upload(fileOf(Buffer.from('NOTPDF')), {}, undefined)).rejects.toThrow(
      InvalidFileException,
    );
  });

  it('upload_pdfAcimaDoLimite_lancaInvalidFile', async () => {
    await expect(
      controller.upload(fileOf(pdfBuffer, 'application/pdf', 20 * 1024 * 1024), {}, undefined),
    ).rejects.toThrow(InvalidFileException);
  });

  it('upload_pdfValido_criaJobSalvaEnfileiraRetornaJobId', async () => {
    const res = await controller.upload(fileOf(pdfBuffer), { leadId: 'lead1' }, undefined);

    expect(jobRepo.create).toHaveBeenCalledWith('lead1');
    expect(storage.save).toHaveBeenCalledWith('job1', expect.any(Buffer));
    expect(queue.add).toHaveBeenCalledWith('calculation', {
      jobId: 'job1',
      filePath: '/tmp/job1.pdf',
    });
    expect(res.data.jobId).toBe('job1');
  });
});
