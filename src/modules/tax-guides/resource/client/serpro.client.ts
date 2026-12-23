import { HttpStatus } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SERPRO_CNPJ_TYPE, SERPRO_HTTP } from '@modules/tax-guides/constants/serpro.constants';
import { TaxGuideException } from '@modules/tax-guides/exception/tax-guide.exception';
import { SerproHttp } from '@modules/tax-guides/resource/client/serpro-http';
import { SerproGateway, SerproReply, SerproRequest } from '@modules/tax-guides/types/serpro.type';

interface SerproSession {
  accessToken: string;
  jwtToken: string;
  expiresAt: number;
}

const cnpjParty = (numero: string) => ({ numero, tipo: SERPRO_CNPJ_TYPE });

/** Integra Contador client. The contractor is also the author of every request. */
export class SerproClient implements SerproGateway {
  private session: Promise<SerproSession> | null = null;

  constructor(
    private readonly config: ConfigService,
    private readonly http: SerproHttp,
  ) {}

  async emit(request: SerproRequest): Promise<SerproReply> {
    const reply = await this.send(request);
    if (reply.httpStatus !== HttpStatus.UNAUTHORIZED) return reply;
    this.session = null;
    return this.send(request);
  }

  private async send(request: SerproRequest): Promise<SerproReply> {
    const { accessToken, jwtToken } = await this.currentSession();
    return this.http.post({
      url: SERPRO_HTTP.EMIT_URL,
      headers: {
        Authorization: `Bearer ${accessToken}`,
        jwt_token: jwtToken,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: this.envelope(request),
      timeoutMs: SERPRO_HTTP.EMIT_TIMEOUT_MS,
    });
  }

  private envelope({ cnpj, dados, ...service }: SerproRequest): string {
    const contractor = cnpjParty(this.config.getOrThrow<string>('SERPRO_CONTRACTOR_CNPJ'));
    return JSON.stringify({
      contratante: contractor,
      autorPedidoDados: contractor,
      contribuinte: cnpjParty(cnpj),
      pedidoDados: { ...service, dados: JSON.stringify(dados) },
    });
  }

  /** Concurrent callers share the same promise, so there is one authentication at a time. */
  private async currentSession(): Promise<SerproSession> {
    const existing = this.session;
    if (existing && (await existing).expiresAt > Date.now()) return existing;
    // Another caller may have renewed it while this one was waiting.
    if (this.session === existing) this.session = this.authenticate();
    const pending = this.session;
    try {
      return await pending;
    } catch (err) {
      if (this.session === pending) this.session = null;
      throw err;
    }
  }

  private async authenticate(): Promise<SerproSession> {
    const key = this.config.getOrThrow<string>('SERPRO_CONSUMER_KEY');
    const secret = this.config.getOrThrow<string>('SERPRO_CONSUMER_SECRET');
    const { httpStatus, body } = await this.http.post({
      url: SERPRO_HTTP.AUTH_URL,
      headers: {
        Authorization: `Basic ${Buffer.from(`${key}:${secret}`).toString('base64')}`,
        'Role-Type': SERPRO_HTTP.ROLE_TYPE,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: SERPRO_HTTP.AUTH_BODY,
      timeoutMs: SERPRO_HTTP.AUTH_TIMEOUT_MS,
      certificate: {
        pfx: Buffer.from(this.config.getOrThrow<string>('SERPRO_CERT_PFX_BASE64'), 'base64'),
        passphrase: this.config.getOrThrow<string>('SERPRO_CERT_PASSPHRASE'),
      },
    });
    const tokens = body as { access_token?: string; jwt_token?: string; expires_in?: number };
    if (!tokens?.access_token || !tokens.jwt_token) {
      throw new TaxGuideException('GUIDE_PROVIDER_ERROR', [`AUTH-HTTP-${httpStatus}`]);
    }
    return {
      accessToken: tokens.access_token,
      jwtToken: tokens.jwt_token,
      expiresAt: Date.now() + Number(tokens.expires_in) * 1000 - SERPRO_HTTP.TOKEN_MARGIN_MS,
    };
  }
}
