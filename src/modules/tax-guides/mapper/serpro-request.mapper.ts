import { GuideType } from '@prisma/client';
import {
  DARF_PERIODS,
  THIRTEENTH_SALARY,
} from '@modules/tax-guides/constants/tax-guides.constants';
import { GuideOrder } from '@modules/tax-guides/types/guide-order.type';
import { SerproRequest } from '@modules/tax-guides/types/serpro.type';

const compact = (date: string): string => date.replace(/-/g, '');
const midnight = (date: string): string => `${date}T00:00:00`;

const dasData = (order: GuideOrder): SerproRequest['dados'] => ({
  periodoApuracao: compact(order.period),
  ...(order.paymentDate && { dataConsolidacao: compact(order.paymentDate) }),
});

const dctfWebData = ({ period, paymentDate }: GuideOrder): SerproRequest['dados'] => {
  const [anoPA, month] = period.split('-');
  const competence =
    month === THIRTEENTH_SALARY
      ? { categoria: 'GERAL_13o_SALARIO', anoPA }
      : { categoria: 'GERAL_MENSAL', anoPA, mesPA: month };
  // Serpro takes this one as an integer.
  return {
    ...competence,
    ...(paymentDate && { DataAcolhimentoProposta: Number(compact(paymentDate)) }),
  };
};

const darfData = ({ darf, paymentDate }: GuideOrder): SerproRequest['dados'] => ({
  codigoReceita: darf.revenueCode,
  codigoReceitaExtensao: darf.revenueExtension,
  tipoPA: DARF_PERIODS[darf.periodType].code,
  dataPA: darf.period,
  ...(darf.dueDate ? { vencimento: midnight(darf.dueDate) } : { cota: String(darf.quota) }),
  ...(darf.referenceNumber && { numeroReferencia: darf.referenceNumber }),
  valorImposto: darf.principalAmount.toFixed(2),
  dataConsolidacao: midnight(paymentDate),
});

export const toSerproRequest = (order: GuideOrder, today: string): SerproRequest => {
  const { cnpj, paymentDate } = order;
  switch (order.type) {
    case GuideType.DAS_MEI:
      return {
        cnpj,
        idSistema: 'PGMEI',
        idServico: 'GERARDASPDF21',
        versaoSistema: '1.0',
        dados: dasData(order),
      };
    case GuideType.DAS_SIMPLES:
      return {
        cnpj,
        idSistema: 'PGDASD',
        idServico: 'GERARDAS12',
        versaoSistema: '1.0',
        // This service only accepts a future date; without one it uses today.
        dados: dasData({ ...order, paymentDate: paymentDate === today ? null : paymentDate }),
      };
    case GuideType.DCTFWEB:
      return {
        cnpj,
        idSistema: 'DCTFWEB',
        idServico: 'GERARGUIA31',
        versaoSistema: '1.0',
        dados: dctfWebData(order),
      };
    case GuideType.DARF:
      return {
        cnpj,
        idSistema: 'SICALC',
        idServico: 'CONSOLIDARGERARDARF51',
        versaoSistema: '2.9',
        dados: darfData(order),
      };
  }
};
