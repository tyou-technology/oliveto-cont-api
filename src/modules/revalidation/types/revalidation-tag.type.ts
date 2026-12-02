import { REVALIDATION_TAGS } from '@modules/revalidation/constants/revalidation.constants';

export type RevalidationTag = (typeof REVALIDATION_TAGS)[keyof typeof REVALIDATION_TAGS];
