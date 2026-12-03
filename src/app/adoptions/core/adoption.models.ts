import type { AdoptionAnswers } from './adoption-questionnaire';

export type YesNo = 'yes' | 'no';

export type HousingType = 'owned' | 'rented' | 'other';

export type HomeSafetyStatus = 'protected' | 'will_install' | 'no' | 'not_applicable';

export type AdoptableCatSex = 'FEMALE' | 'MALE';

export type PublicAdoptableCatStatus = 'AVAILABLE' | 'RESERVED';

export interface AdoptableCat {
  id: string;
  name: string;
  sex: AdoptableCatSex;
  birthDate: string | null;
  shortDescription: string;
  imageUrl: string | null;
  status: PublicAdoptableCatStatus;
}

export interface AdoptionApplicationRequest {
  adoptableCatId?: string | null;
  applicant: {
    fullName: string;
    email: string;
    phone: string;
  };
  home: {
    hasOtherPets: boolean;
    hasRegularVet?: boolean;
    regularVetName?: string;
    vaccinationsUpToDate?: boolean;
    petsNeutered?: boolean;
    petsFivFelvTestStatus?: YesNo | 'not_applicable';
    petsDescription?: string;
    householdAgrees: boolean;
    housingType: HousingType;
    rentalAllowsPets?: boolean;
    trustedCaregiver: boolean;
  };
  adaptation: {
    willingToSupportAdaptation: boolean;
  };
  care: {
    hasStableIncome: boolean;
    canCoverVetEmergency: boolean;
    previousPetsDeathContext: string;
  };
  safety: {
    homeSafetyStatus: HomeSafetyStatus;
  };
  commitments: {
    acceptsMandatoryNeutering: boolean;
    commitsNeuteringProof: boolean;
    acceptsFollowUp: boolean;
    acceptsResponsibleReturnClause: boolean;
    acceptsLongTermCommitment: boolean;
  };
  website: string;
}

export interface AdoptionApplicationResponse {
  success: true;
}

export interface AdoptionApplicationV2 {
  adoptableCatId: string;
  submissionId: string;
  conditionsVersion: string;
  applicant: AdoptionApplicationRequest['applicant'];
  answers: AdoptionAnswers;
  website: string;
}

export type StoredAdoptionApplication =
  | Omit<AdoptionApplicationRequest, 'website'>
  | (Omit<AdoptionApplicationV2, 'website' | 'submissionId' | 'adoptableCatId'> & {
      adoptableCatId?: string | null;
      acceptedAt: string;
    });
