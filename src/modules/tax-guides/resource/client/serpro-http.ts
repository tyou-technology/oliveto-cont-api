import { HttpStatus, Injectable } from '@nestjs/common';
import { request } from 'https';
import { SerproReply } from '@modules/tax-guides/types/serpro.type';

export interface SerproPost {
  url: string;
  headers: Record<string, string>;
  body: string;
  timeoutMs: number;
  certificate?: { pfx: Buffer; passphrase: string };
}

const parseJson = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};

/** Node's https instead of fetch, because fetch cannot present a client certificate. */
@Injectable()
export class SerproHttp {
  /** A timeout resolves as 504, the same answer Serpro gives when it is the slow side. */
  post({ url, headers, body, timeoutMs, certificate }: SerproPost): Promise<SerproReply> {
    const signal = AbortSignal.timeout(timeoutMs);
    return new Promise((resolve, reject) => {
      const fail = (err: Error) =>
        signal.aborted
          ? resolve({ httpStatus: HttpStatus.GATEWAY_TIMEOUT, body: null })
          : reject(err);
      const req = request(
        url,
        {
          method: 'POST',
          headers: { ...headers, 'Content-Length': Buffer.byteLength(body) },
          signal,
          ...certificate,
        },
        (res) => {
          const chunks: Buffer[] = [];
          res.on('data', (chunk: Buffer) => chunks.push(chunk));
          res.on('error', fail);
          res.on('end', () =>
            resolve({
              httpStatus: res.statusCode,
              body: parseJson(Buffer.concat(chunks).toString('utf8')),
            }),
          );
        },
      );
      req.on('error', fail);
      req.end(body);
    });
  }
}
