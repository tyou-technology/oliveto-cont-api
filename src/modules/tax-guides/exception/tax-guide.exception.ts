import { HttpException } from '@nestjs/common';
import {
  TAX_GUIDE_ERRORS,
  TaxGuideErrorCode,
} from '@modules/tax-guides/constants/tax-guide-errors.constants';

export class TaxGuideException extends HttpException {
  constructor(
    readonly code: TaxGuideErrorCode,
    /** Serpro message codes behind the failure; stored, never sent to the client. */
    readonly providerCodes: string[] = [],
  ) {
    const [status, message] = TAX_GUIDE_ERRORS[code];
    super({ code, message }, status);
  }
}
