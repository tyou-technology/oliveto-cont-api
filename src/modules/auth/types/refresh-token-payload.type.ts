export interface RefreshTokenPayload {
  sub: string;
  jti: string;
  // Claims padrão preenchidos pelo jsonwebtoken (segundos desde epoch).
  iat: number;
  exp: number;
}
