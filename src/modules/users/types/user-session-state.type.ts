import { Role } from '@common/types/enums';

export interface UserSessionState {
  id: string;
  email: string;
  role: Role;
  passwordChangedAt: Date | null;
}
