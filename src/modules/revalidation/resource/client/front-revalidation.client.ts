import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { REVALIDATION_HTTP } from '@modules/revalidation/constants/revalidation.constants';
import { RevalidationTag } from '@modules/revalidation/types/revalidation-tag.type';

/**
 * Asks the Next.js front to drop its ISR cache for a tag after content
 * changes. Fire-and-forget: it never throws and never delays the API
 * response; on failure the front's time-based revalidation still applies.
 * The secret goes in a header so it never ends up in access logs.
 */
@Injectable()
export class FrontRevalidationClient {
  private readonly logger = new Logger(FrontRevalidationClient.name);
  private readonly endpoint: string | null;
  private readonly secret: string | null;

  constructor(config: ConfigService) {
    const baseUrl = config.get<string>('FRONT_REVALIDATE_URL');
    this.endpoint = baseUrl ? `${baseUrl.replace(/\/+$/, '')}${REVALIDATION_HTTP.path}` : null;
    this.secret = config.get<string>('REVALIDATE_SECRET') ?? null;
  }

  revalidate(tag: RevalidationTag): void {
    if (!this.endpoint || !this.secret) {
      this.logger.debug(`Front revalidation disabled; skipping tag "${tag}"`);
      return;
    }
    void this.send(this.endpoint, this.secret, tag);
  }

  private async send(endpoint: string, secret: string, tag: RevalidationTag): Promise<void> {
    try {
      const response = await globalThis.fetch(endpoint, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          [REVALIDATION_HTTP.secretHeader]: secret,
        },
        body: JSON.stringify({ tag }),
        signal: AbortSignal.timeout(REVALIDATION_HTTP.timeoutMs),
      });
      if (!response.ok) {
        this.logger.warn(`Front revalidation for "${tag}" returned ${response.status}`);
      }
    } catch (err) {
      this.logger.warn(`Front revalidation for "${tag}" failed: ${(err as Error).message}`);
    }
  }
}
