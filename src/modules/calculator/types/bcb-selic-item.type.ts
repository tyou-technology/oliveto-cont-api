// Item bruto da série 4390 (SELIC % a.m.) retornado pela API do BCB.
export type Bcb4390Item = {
  data: string; // 'DD/MM/AAAA'
  valor: string; // percentual com vírgula decimal
};
