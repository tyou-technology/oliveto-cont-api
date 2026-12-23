import { SerproClient } from '@modules/tax-guides/resource/client/serpro.client';
import { SerproHttp } from '@modules/tax-guides/resource/client/serpro-http';

const settings: Record<string, string> = {
  SERPRO_CONSUMER_KEY: 'key',
  SERPRO_CONSUMER_SECRET: 'secret',
  SERPRO_CERT_PFX_BASE64: Buffer.from('pfx').toString('base64'),
  SERPRO_CERT_PASSPHRASE: 'pass',
  SERPRO_CONTRACTOR_CNPJ: '11222333000181',
};
const request = {
  cnpj: '12ABC34501DE35',
  idSistema: 'PGMEI',
  idServico: 'GERARDASPDF21',
  versaoSistema: '1.0',
  dados: { periodoApuracao: '202610' },
};
const token = (n: number, expires_in = 2008) => ({
  httpStatus: 200,
  body: { access_token: `access${n}`, jwt_token: `jwt${n}`, expires_in },
});
const ok = { httpStatus: 200, body: { status: 200 } };

describe('SerproClient', () => {
  const post = jest.fn();
  const authCalls = () => post.mock.calls.filter(([call]) => call.url.endsWith('/authenticate'));
  const emitCalls = () => post.mock.calls.filter(([call]) => call.url.endsWith('/Emitir'));
  let client: SerproClient;

  beforeEach(() => {
    jest.useFakeTimers({ now: new Date('2026-12-23T12:00:00Z') });
    post.mockReset();
    client = new SerproClient(
      { getOrThrow: (key: string) => settings[key] } as never,
      { post } as unknown as SerproHttp,
    );
  });
  afterEach(() => jest.useRealTimers());

  it('authenticates with the certificate, then sends the documented envelope', async () => {
    post.mockResolvedValueOnce(token(1)).mockResolvedValueOnce(ok);

    await expect(client.emit(request)).resolves.toEqual(ok);

    expect(authCalls()[0][0]).toMatchObject({
      headers: {
        Authorization: `Basic ${Buffer.from('key:secret').toString('base64')}`,
        'Role-Type': 'TERCEIROS',
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: 'grant_type=client_credentials',
      certificate: { pfx: Buffer.from('pfx'), passphrase: 'pass' },
    });
    const sent = emitCalls()[0][0];
    expect(sent.headers).toMatchObject({ Authorization: 'Bearer access1', jwt_token: 'jwt1' });
    expect(sent.certificate).toBeUndefined();
    expect(JSON.parse(sent.body)).toEqual({
      contratante: { numero: '11222333000181', tipo: 2 },
      autorPedidoDados: { numero: '11222333000181', tipo: 2 },
      contribuinte: { numero: '12ABC34501DE35', tipo: 2 },
      pedidoDados: {
        idSistema: 'PGMEI',
        idServico: 'GERARDASPDF21',
        versaoSistema: '1.0',
        dados: '{"periodoApuracao":"202610"}',
      },
    });
  });

  it('shares one authentication between concurrent calls and reuses it', async () => {
    post.mockImplementation(async ({ url }) => (url.endsWith('/authenticate') ? token(1) : ok));
    await Promise.all([client.emit(request), client.emit(request)]);
    await client.emit(request);
    expect(authCalls()).toHaveLength(1);
  });

  it('renews shortly before the token expires', async () => {
    post.mockImplementation(async ({ url }) =>
      url.endsWith('/authenticate') ? token(1, 600) : ok,
    );
    await client.emit(request);
    jest.advanceTimersByTime(560_000);
    await client.emit(request);
    expect(authCalls()).toHaveLength(2);
  });

  it('authenticates again and retries once on 401', async () => {
    const denied = { httpStatus: 401, body: null };
    post
      .mockResolvedValueOnce(token(1))
      .mockResolvedValueOnce(denied)
      .mockResolvedValueOnce(token(2))
      .mockResolvedValueOnce(denied);

    await expect(client.emit(request)).resolves.toEqual(denied);
    expect(emitCalls()).toHaveLength(2);
    expect(emitCalls()[1][0].headers.Authorization).toBe('Bearer access2');
  });

  it('fails when authentication is refused, and tries again on the next call', async () => {
    post.mockResolvedValueOnce({ httpStatus: 401, body: null });
    await expect(client.emit(request)).rejects.toMatchObject({ code: 'GUIDE_PROVIDER_ERROR' });

    post.mockResolvedValueOnce(token(1)).mockResolvedValueOnce(ok);
    await expect(client.emit(request)).resolves.toEqual(ok);
  });
});
