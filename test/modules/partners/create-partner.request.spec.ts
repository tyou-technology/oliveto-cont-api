import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreatePartnerRequest } from '@modules/partners/dto/create-partner.request';
import { UpdatePartnerRequest } from '@modules/partners/dto/update-partner.request';

// Mirrors the global ValidationPipe options (implicit conversion on), which is
// exactly what turned "false" into true before the explicit transform.
const toDto = <T extends object>(cls: new () => T, body: Record<string, string>) =>
  plainToInstance(cls, body, { enableImplicitConversion: true });

const errorsFor = async <T extends object>(cls: new () => T, body: Record<string, string>) =>
  (await validate(toDto(cls, body))).map((e) => e.property);

const valid = { name: 'Sucatão', linkUrl: 'https://wa.me/5543999999999' };

describe('CreatePartnerRequest (multipart fields)', () => {
  it('accepts site, WhatsApp and Instagram links', async () => {
    for (const linkUrl of [
      'https://sucatao.com.br',
      'https://wa.me/5543999999999',
      'https://www.instagram.com/oliveto',
    ]) {
      expect(await errorsFor(CreatePartnerRequest, { ...valid, linkUrl })).toEqual([]);
    }
  });

  it.each(['javascript:alert(1)', 'data:text/html,hi', 'wa.me/5543', 'ftp://x.com'])(
    'rejects unsafe or relative link %s',
    async (linkUrl) => {
      expect(await errorsFor(CreatePartnerRequest, { ...valid, linkUrl })).toContain('linkUrl');
    },
  );

  it('rejects a one-letter name', async () => {
    expect(await errorsFor(CreatePartnerRequest, { ...valid, name: 'A' })).toContain('name');
  });

  it.each([
    ['false', false],
    ['0', false],
    ['true', true],
    ['1', true],
  ])('converts isActive "%s" to %s', (raw, expected) => {
    expect(toDto(CreatePartnerRequest, { ...valid, isActive: raw }).isActive).toBe(expected);
  });

  it('rejects an isActive value that is not a boolean', async () => {
    expect(await errorsFor(CreatePartnerRequest, { ...valid, isActive: 'maybe' })).toContain(
      'isActive',
    );
  });

  it('converts displayOrder to an integer and rejects negatives', async () => {
    expect(toDto(CreatePartnerRequest, { ...valid, displayOrder: '3' }).displayOrder).toBe(3);
    expect(await errorsFor(CreatePartnerRequest, { ...valid, displayOrder: '-1' })).toContain(
      'displayOrder',
    );
  });
});

describe('UpdatePartnerRequest', () => {
  it('allows a partial body', async () => {
    expect(await errorsFor(UpdatePartnerRequest, { isActive: 'false' })).toEqual([]);
  });
});
