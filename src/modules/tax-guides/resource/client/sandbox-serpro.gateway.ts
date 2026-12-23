import { SerproGateway, SerproReply, SerproRequest } from '@modules/tax-guides/types/serpro.type';

/** Periods that force a result, listed in docs/specs/tax-guides.md, section 5. */
const REFUSALS: Record<string, string> = {
  '202001': '[Aviso-PGMEI-MSG_23018]',
  '202002': '[EntradaIncorreta-PGDASD-MSG_ISN_005]',
  '202003': 'APIGUIA02',
  '202005': '[AcessoNegado-ICGERENCIADOR-022]',
};
const TIMEOUT_PERIOD = '202004';
const NOTICE_PERIOD = '202006';
const SUCCESS = '[Sucesso-SANDBOX]';
const NOTICE = '[Aviso-PGMEI-MSG_13012]';

const buildPdf = (text: string): string => {
  const stream = `BT /F1 16 Tf 40 780 Td (SANDBOX - DOCUMENTO SEM VALOR) Tj 0 -28 Td (${text}) Tj ET`;
  const objects = [
    '<</Type/Catalog/Pages 2 0 R>>',
    '<</Type/Pages/Kids[3 0 R]/Count 1>>',
    '<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>',
    `<</Length ${stream.length}>>stream\n${stream}\nendstream`,
    '<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>',
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = objects.map((object, index) => {
    const offset = pdf.length;
    pdf += `${index + 1} 0 obj${object}endobj\n`;
    return String(offset).padStart(10, '0');
  });
  const xref = offsets.map((offset) => `${offset} 00000 n \n`).join('');
  const size = objects.length + 1;
  pdf += `xref\n0 ${size}\n0000000000 65535 f \n${xref}trailer<</Size ${size}/Root 1 0 R>>\nstartxref\n${pdf.length}\n%%EOF`;
  return Buffer.from(pdf, 'latin1').toString('base64');
};

const reply = (dados: unknown, codes: string[], httpStatus = 200): SerproReply => ({
  httpStatus,
  body: {
    status: httpStatus,
    dados: dados ? JSON.stringify(dados) : '',
    mensagens: codes.map((codigo) => ({ codigo, texto: 'Sandbox' })),
  },
});

/** The 20th of the month after the period, as in a real DAS. */
const dasDueDate = (period: string): string => {
  const following = new Date(Date.UTC(Number(period.slice(0, 4)), Number(period.slice(4)), 20));
  return following.toISOString().slice(0, 10).replace(/-/g, '');
};

/** Answers like Serpro, in the shapes its trial API returns, without leaving the process. */
export class SandboxSerproGateway implements SerproGateway {
  async emit({ idSistema, dados }: SerproRequest): Promise<SerproReply> {
    const period = String(dados.periodoApuracao ?? `${dados.anoPA ?? ''}${dados.mesPA ?? ''}`);
    if (period === TIMEOUT_PERIOD) return reply(null, [], 504);
    if (REFUSALS[period]) return reply(null, [REFUSALS[period]]);
    const codes = period === NOTICE_PERIOD ? [NOTICE, SUCCESS] : [SUCCESS];
    return reply(this.document(idSistema, period, dados), codes);
  }

  private document(system: string, period: string, dados: SerproRequest['dados']): unknown {
    if (system === 'DCTFWEB') return { PDFByteArrayBase64: buildPdf(`DCTFWeb ${period}`) };
    if (system === 'SICALC') return this.darf(dados);
    const date = dados.dataConsolidacao;
    const valores = date
      ? { principal: 100, multa: 10, juros: 5, total: 115 }
      : { principal: 100, multa: 0, juros: 0, total: 100 };
    const detail = {
      numeroDocumento: '00000000000000000',
      dataVencimento: dasDueDate(period),
      dataLimiteAcolhimento: date ?? dasDueDate(period),
      valores,
    };
    const pdf = buildPdf(`DAS ${period} - R$ ${valores.total}`);
    return system === 'PGMEI'
      ? [{ pdf, detalhamento: [detail] }]
      : [{ pdf, detalhamentoDas: detail }];
  }

  private darf(dados: SerproRequest['dados']): unknown {
    const principal = Number(dados.valorImposto);
    const total = Number((principal + 15).toFixed(2));
    return {
      consolidado: {
        valorPrincipalMoedaCorrente: principal,
        valorMultaMora: 10,
        valorJuros: 5,
        valorTotalConsolidado: total,
        dataValidadeCalculo: dados.dataConsolidacao,
      },
      darf: buildPdf(`DARF ${dados.codigoReceita} - R$ ${total}`),
    };
  }
}
