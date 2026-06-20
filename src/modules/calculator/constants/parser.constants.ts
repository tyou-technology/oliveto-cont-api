// Linha de remuneração do CNIS analítico (seção "Relações Previdenciárias"):
//   MM/AAAA  CNPJ_contratante [CNPJ_estab] [CNPJ_tomador]  Forma  Remuneração  [Indicadores]
export const COMPETENCIA_TOKEN_REGEX = /^\d{2}\/\d{4}$/;
export const CNPJ_TOKEN_REGEX = /^\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}$/;
// Coluna "Contratante" em extratos recentes traz só a raiz do CNPJ (XX.XXX.XXX);
// o CNPJ completo aparece na coluna "Estabelecimento" seguinte.
export const CNPJ_PREFIX_REGEX = /^\d{2}\.\d{3}\.\d{3}$/;
export const REMUNERACAO_REGEX = /^\d{1,3}(?:\.\d{3})*,\d{2}$/;
// Espaços não-quebráveis / zero-width que o PDF do CNIS injeta entre dígitos.
export const INVISIBLE_CHARS_REGEX = /[ ​‌‍﻿]/g;
