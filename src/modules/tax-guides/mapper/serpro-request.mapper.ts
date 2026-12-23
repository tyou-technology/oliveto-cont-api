import { GenerateGuidesRequest } from '@modules/tax-guides/dto/generate-guides.request';
import { GuideType } from '@modules/tax-guides/types/guide-type.type';
import { SerproRequest } from '@modules/tax-guides/types/serpro.type';

type Dados = SerproRequest['dados'];

const compact = (date: string): string => date.replace(/-/g, '');
const midnight = (date: string): string => `${date}T00:00:00`;

const dasData = (period: string, paymentDate?: string): Dados => ({
  periodoApuracao: compact(period),
  ...(paymentDate && { dataConsolidacao: compact(paymentDate) }),
});

const dctfWebData = ({ period, paymentDate }: GenerateGuidesRequest): Dados => {
  const [anoPA, mesPA] = period.split('-');
  return {
    categoria: 'GERAL_MENSAL',
    anoPA,
    mesPA,
    // Serpro takes this one as an integer.
    ...(paymentDate && { DataAcolhimentoProposta: Number(compact(paymentDate)) }),
  };
};

const darfData = ({ period, paymentDate, darf }: GenerateGuidesRequest, today: string): Dados => {
  const [year, month] = period.split('-');
  return {
    codigoReceita: darf.revenueCode,
    codigoReceitaExtensao: darf.revenueExtension,
    tipoPA: 'ME',
    dataPA: `${month}/${year}`,
    vencimento: midnight(darf.dueDate),
    valorImposto: darf.amount.toFixed(2),
    dataConsolidacao: midnight(paymentDate ?? today),
  };
};

/** Maps a request to the Serpro service of the guide. `today` is the São Paulo day. */
export const toSerproRequest = (
  type: GuideType,
  dto: GenerateGuidesRequest,
  today: string,
): SerproRequest => {
  const { cnpj, period, paymentDate } = dto;
  switch (type) {
    case 'DAS_MEI':
      return {
        cnpj,
        idSistema: 'PGMEI',
        idServico: 'GERARDASPDF21',
        versaoSistema: '1.0',
        dados: dasData(period, paymentDate),
      };
    case 'DAS_SIMPLES':
      return {
        cnpj,
        idSistema: 'PGDASD',
        idServico: 'GERARDAS12',
        versaoSistema: '1.0',
        // This service only accepts a future date; without one it uses today.
        dados: dasData(period, paymentDate === today ? undefined : paymentDate),
      };
    case 'DCTFWEB':
      return {
        cnpj,
        idSistema: 'DCTFWEB',
        idServico: 'GERARGUIA31',
        versaoSistema: '1.0',
        dados: dctfWebData(dto),
      };
    case 'DARF':
      return {
        cnpj,
        idSistema: 'SICALC',
        idServico: 'CONSOLIDARGERARDARF51',
        versaoSistema: '2.9',
        dados: darfData(dto, today),
      };
  }
};
