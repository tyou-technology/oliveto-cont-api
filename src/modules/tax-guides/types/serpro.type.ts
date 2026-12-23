export interface SerproRequest {
  cnpj: string;
  idSistema: string;
  idServico: string;
  versaoSistema: string;
  dados: Record<string, string | number>;
}

export interface SerproReply {
  httpStatus: number;
  /** Parsed JSON, or null when the body was empty or not JSON. */
  body: unknown;
}
