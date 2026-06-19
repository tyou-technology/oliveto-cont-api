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

  it('extrairDeTexto_linhasSequencial9_retornaRegistros', () => {
    const texto = [
      'Seq. CNPJ Forma Competência Remuneração',
      '9 75.222.224/0001-47 Cooperado 10/2021 8.000,00',
      '9 12.345.678/0001-90 Não Cooperado 10/2021 4.569,90',
      '1 99.999.999/0001-99 Empregado 10/2021 1.000,00', // sequencial != 9, ignorado
    ].join('\n');

    const registros = service.extrairDeTexto(texto);

    expect(registros).toHaveLength(2);
    expect(registros[0]).toMatchObject({
      competencia: '10/2021',
      cnpj: '75222224000147',
      modalidade: Modalidade.COOPERADO,
      remuneracao: 8000.0,
    });
    expect(registros[1]).toMatchObject({
      cnpj: '12345678000190',
      modalidade: Modalidade.NAO_COOPERADO,
      remuneracao: 4569.9,
    });
  });

  it('extrairDeTexto_formaDesconhecida_marcaRevisarManualmente', () => {
    const texto = '9 75.222.224/0001-47 Estagiario 03/2022 2.500,00';
    const [registro] = service.extrairDeTexto(texto);
    expect(registro.modalidade).toBe(Modalidade.REVISAR);
    expect(registro.revisarManualmente).toBe(true);
  });

  // Extração de PDF real (Seção 8.3): mesma fonte com Forma mudando no tempo,
  // CNPJ truncado, remuneração acima do teto. Converter quando houver um CNIS
  // de amostra censurado em __fixtures__.
  it.todo('extrair_pdfAmostraCensurado_baterParticularidadesSecao83');
});
