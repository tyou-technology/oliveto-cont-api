import { ParserCnisService } from '@modules/calculator/service/parser-cnis.service';
import { Modalidade } from '@prisma/client';

describe('ParserCnisService', () => {
  const service = new ParserCnisService();

  it('normalizarCnpj_comCaracteresInvisiveis_soDigitos', () => {
    expect(service.normalizarCnpj('75.222.224/0001-47 ')).toBe('75222224000147');
    expect(service.normalizarCnpj('75.222.224')).toBe('75222224'); // truncado tolerado
  });

  it('normalizarForma_naoCooperadoComAcentoErrado_mapeiaNaoCooperado', () => {
    expect(service.normalizarForma('nao cooperado')).toBe(Modalidade.NAO_COOPERADO);
    expect(service.normalizarForma('Não Cooperado')).toBe(Modalidade.NAO_COOPERADO);
    expect(service.normalizarForma('Cooperado')).toBe(Modalidade.COOPERADO);
  });

  it('normalizarForma_vazia_marcaParaRevisao', () => {
    // Forma vazia/desconhecida -> sentinela REVISAR (0% + flag), distinta de RPPS.
    expect(service.normalizarForma('')).toBe(Modalidade.REVISAR);
    expect(service.normalizarForma('Qualquer Coisa')).toBe(Modalidade.REVISAR);
  });

  // Formato analítico antigo: competência + CNPJ(s) completo(s) + Forma + remuneração.
  it('extrairDeTexto_formatoAntigoCnpjCompleto_retornaRegistros', () => {
    const texto = [
      'Competência Contrat. Estabelecimento Tomador Forma Prestação Serviço Remuneração',
      '04/2003 12.345.678/0001-90 12.345.678/0001-90 Normal 29,37',
      '06/2003 75.222.224/0001-47 75.222.224/0001-47 75.222.224/0001-47 Cooperado 1.869,37 PREM-EXT',
    ].join('\n');

    const registros = service.extrairDeTexto(texto);

    expect(registros).toHaveLength(2);
    expect(registros[0]).toMatchObject({
      competencia: '04/2003',
      cnpj: '12345678000190',
      modalidade: Modalidade.NORMAL,
      remuneracao: 29.37,
    });
    expect(registros[1]).toMatchObject({
      cnpj: '75222224000147',
      modalidade: Modalidade.COOPERADO,
      remuneracao: 1869.37,
    });
  });

  // Formato recente: coluna Contratante traz só a raiz (XX.XXX.XXX); o CNPJ
  // completo vem na coluna Estabelecimento. A identidade registrada é a completa.
  it('extrairDeTexto_formatoRecenteRaizTruncada_usaCnpjCompleto', () => {
    const texto = [
      '01/2022 10.386.855 10.386.855/0001-56 Não Cooperado 1.212,00',
      '01/2022 75.222.224 75.222.224/0001-47 Cooperado 14.259,10',
    ].join('\n');

    const registros = service.extrairDeTexto(texto);

    expect(registros).toHaveLength(2);
    expect(registros[0]).toMatchObject({
      competencia: '01/2022',
      cnpj: '10386855000156',
      modalidade: Modalidade.NAO_COOPERADO,
      remuneracao: 1212.0,
    });
    expect(registros[1]).toMatchObject({
      cnpj: '75222224000147',
      modalidade: Modalidade.COOPERADO,
      remuneracao: 14259.1,
    });
  });

  it('extrairDeTexto_linhasDeCabecalhoOuResumo_saoIgnoradas', () => {
    const texto = [
      'NIT: 114.53664.08-9 CPF: 686.929.519-00 Nome: FULANO',
      'Página 8 de 35',
      '10/2002 18/11/2002 600,00 11/2002 16/12/2002 600,00', // resumo (2ª col é data, não CNPJ)
      '9 AGRUPAMENTO DE CONTRATANTES Contribuinte Individual 01/04/2003 31/03/2026',
    ].join('\n');

    expect(service.extrairDeTexto(texto)).toHaveLength(0);
  });

  it('extrairDeTexto_formaAusente_marcaRevisarManualmente', () => {
    const texto = '05/2025 11.111.111/0001-11 9.999,99';
    const [registro] = service.extrairDeTexto(texto);
    expect(registro.modalidade).toBe(Modalidade.REVISAR);
    expect(registro.revisarManualmente).toBe(true);
  });
});
