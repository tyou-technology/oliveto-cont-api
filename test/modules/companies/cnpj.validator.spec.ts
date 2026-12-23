import { isValidCnpj, normalizeCnpj } from '@modules/companies/validation/cnpj.validator';

describe('CNPJ validation', () => {
  it.each(['11222333000181', '12ABC34501DE35'])('accepts %s', (cnpj) => {
    expect(isValidCnpj(cnpj)).toBe(true);
  });

  it.each(['11222333000182', '12ABC34501DE36', '00000000000000', '1122233300018', '', 'x'])(
    'rejects "%s"',
    (cnpj) => {
      expect(isValidCnpj(cnpj)).toBe(false);
    },
  );

  it('strips punctuation and upper-cases', () => {
    expect(normalizeCnpj('11.222.333/0001-81')).toBe('11222333000181');
    expect(normalizeCnpj('12.abc.345/01de-35')).toBe('12ABC34501DE35');
  });
});
