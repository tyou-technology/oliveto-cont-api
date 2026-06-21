import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { JwtPayload } from '@common/types/jwt-payload.type';
import { JwtRawPayload } from '@modules/auth/types/jwt-raw-payload.type';
import { JWT_ALGORITHM } from '@modules/auth/constants/auth.constants';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(configService: ConfigService) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: configService.get<string>('JWT_SECRET'),
      algorithms: [JWT_ALGORITHM],
    });
  }

  validate(payload: JwtRawPayload): JwtPayload {
    return { id: payload.sub, email: payload.email, role: payload.role };
  }
}
