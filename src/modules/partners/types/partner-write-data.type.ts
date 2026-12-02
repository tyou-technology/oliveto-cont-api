export interface PartnerWriteData {
  name?: string;
  linkUrl?: string;
  displayOrder?: number;
  isActive?: boolean;
  logoKey?: string;
}

export type PartnerCreateData = PartnerWriteData & {
  name: string;
  linkUrl: string;
  logoKey: string;
};
