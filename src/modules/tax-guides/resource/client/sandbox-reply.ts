import { SerproReply, SerproRequest } from '@modules/tax-guides/types/serpro.type';

const REFUSED_COMPETENCE = '202001';

// Readers rebuild the missing xref table, so the file can stay this small.
const FAKE_PDF = Buffer.from(
  `%PDF-1.4
1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj
2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj
3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>endobj
4 0 obj<</Length 58>>stream
BT /F1 18 Tf 60 780 Td (SANDBOX - GUIA SEM VALOR) Tj ET   
endstream endobj
5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj
trailer<</Root 1 0 R>>
%%EOF`,
).toString('base64');

const reply = (dados: unknown, codigo: string, texto: string): SerproReply => ({
  httpStatus: 200,
  body: { dados: JSON.stringify(dados), mensagens: [{ codigo, texto }] },
});

const das = {
  pdf: FAKE_PDF,
  detalhamento: {
    numeroDocumento: '00000000000000000',
    dataVencimento: '20261120',
    dataLimiteAcolhimento: '20261230',
    valores: { principal: 100, multa: 10, juros: 5, total: 115 },
  },
};
const DOCUMENTS: Record<string, unknown> = {
  PGMEI: [das],
  PGDASD: [das],
  DCTFWEB: { PDFByteArrayBase64: FAKE_PDF },
  SICALC: {
    darf: FAKE_PDF,
    consolidado: {
      valorPrincipalMoedaCorrente: 100,
      valorMultaMora: 10,
      valorJuros: 5,
      valorTotalConsolidado: 115,
      dataValidadeCalculo: '2026-12-30T00:00:00',
    },
  },
};

/** Fake answer in Serpro's format, for frontend work without credentials. */
export const sandboxReply = ({ idSistema, dados }: SerproRequest): SerproReply => {
  const competence = dados.periodoApuracao ?? `${dados.anoPA}${dados.mesPA}`;
  return competence === REFUSED_COMPETENCE
    ? reply(null, 'EntradaIncorreta-SANDBOX', 'Não há declaração transmitida para o período.')
    : reply(DOCUMENTS[idSistema], 'Sucesso-SANDBOX', 'ok');
};
