export const SEQUENCIAL_CI = '9'; // Contribuinte Individual

// Posições fixas das colunas iniciais na linha do CNIS analítico.
export const CNIS_COL_SEQUENCIAL = 0;
export const CNIS_COL_CNPJ = 1;
export const CNIS_COL_FORMA_INICIO = 2; // Forma começa após Sequencial + CNPJ
export const COMPETENCIA_TOKEN_REGEX = /^\d{2}\/\d{4}$/;
export const REMUNERACAO_REGEX = /^\d{1,3}(?:\.\d{3})*,\d{2}$/;
// Espaços não-quebráveis / zero-width que o PDF do CNIS injeta entre dígitos.
export const INVISIBLE_CHARS_REGEX = /[ ​‌‍﻿]/g;
