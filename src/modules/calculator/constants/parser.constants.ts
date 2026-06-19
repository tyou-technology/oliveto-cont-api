export const SEQUENCIAL_CI = '9'; // Contribuinte Individual
export const COMPETENCIA_TOKEN_REGEX = /^\d{2}\/\d{4}$/;
export const REMUNERACAO_REGEX = /^\d{1,3}(?:\.\d{3})*,\d{2}$/;
// Espaços não-quebráveis / zero-width que o PDF do CNIS injeta entre dígitos.
export const INVISIBLE_CHARS_REGEX = /[ ​‌‍﻿]/g;
