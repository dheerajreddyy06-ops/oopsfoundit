export type ReportType = "lost" | "found";

export type ItemCategory =
  | "Electronics"
  | "Wallets & Bags"
  | "Keys"
  | "Documents & IDs"
  | "Jewelry & Accessories"
  | "Clothing"
  | "Other";

export type ReportStatus = "active" | "matched" | "recovered";

export type ExtractionMode = "gemini-ai" | "manual" | "deterministic-fallback";

export type MatchingMode = "gemini-ai" | "deterministic-fallback";

export type MatchStatus =
  | "candidate"
  | "verification_requested"
  | "verification_submitted"
  | "verified"
  | "rejected"
  | "recovered";

export type NotificationType =
  | "match_found"
  | "verification_requested"
  | "verification_submitted"
  | "verification_approved"
  | "verification_rejected"
  | "item_recovered";

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string | null;
  isDemo: boolean;
  demoPersona?: "seeker" | "finder";
  createdAt: string;
}

export type DetectedObjectType = "Phone" | "Apparel" | "Logo" | "Other";

export interface PhoneObjectAttributes {
  brand: string;
  model: string;
  screen_size: string;
  processor: string;
  storage: string;
  rear_camera: string;
  front_camera: string;
  release_year: string;
  operating_system: string;
}

export interface ApparelObjectAttributes {
  type: string;
  material: string;
  primary_colors: string[];
  brand: string;
  visible_logo: string;
  pattern: string;
  style_details: string;
}

export interface LogoObjectAttributes {
  brand_name: string;
  logo_type: string;
  visual_description: string;
  dominant_colors: string[];
  text: string;
  tagline: string;
}

export interface OtherObjectAttributes {
  category: string;
  description: string;
  primary_colors: string[];
  material: string;
  visible_text: string;
}

export type DetectedImageObject =
  | {
      object_type: "Phone";
      identified_name: string;
      attributes: PhoneObjectAttributes;
    }
  | {
      object_type: "Apparel";
      identified_name: string;
      attributes: ApparelObjectAttributes;
    }
  | {
      object_type: "Logo";
      identified_name: string;
      attributes: LogoObjectAttributes;
    }
  | {
      object_type: "Other";
      identified_name: string;
      attributes: OtherObjectAttributes;
    };

export interface ImageValidationErrorItem {
  error: {
    code: "INVALID_IMAGE";
    message: string;
  };
}

export interface ExtractedAttributes {
  colors: string[];
  material: string;
  brandOrModel: string;
  distinguishingMarks: string[];
  summary: string;
  extractionMode: ExtractionMode;
}

export interface PrivateClue {
  promptHint: string;
  expectedDetail: string;
}

export interface PrivateVerificationData {
  ownerId: string;
  clues: PrivateClue[];
  handoffInstructions: string;
  updatedAt: string;
}

export interface ItemReport {
  id: string;
  caseNumber: string;
  type: ReportType;
  ownerId: string;
  ownerName: string;
  title: string;
  category: ItemCategory;
  description: string;
  imageUrl: string | null;
  extractedAttributes: ExtractedAttributes;
  eventDate: string;
  locationArea: string;
  locationLandmark: string;
  status: ReportStatus;
  /**
   * Server-sealed (AES-256-GCM) opaque string containing finder private clues
   * for Found reports so server verification routes can evaluate claims
   * without ever exposing secret answers to clients.
   */
  sealedClues?: string | null;
  /**
   * Non-leaking verification questions generated at Found item submission
   * (or lazily on verification request). Never exposes expected answers.
   */
  verificationQuestions?: string[];
  createdAt: string;
  updatedAt: string;
}

export interface ReportSecretRecord {
  reportId: string;
  ownerId: string;
  sealedClues: string;
  createdAt: string;
}

export interface SubScores {
  visual: number;
  description: number;
  category: number;
  location: number;
  time: number;
}

export interface AdvisoryEvaluation {
  score: number;
  verdict: "likely_owner" | "uncertain" | "unlikely";
  summary: string;
  mode: MatchingMode;
}

export interface MatchRecord {
  id: string;
  casePairCode: string;
  lostReportId: string;
  foundReportId: string;
  lostOwnerId: string;
  foundOwnerId: string;
  confidenceScore: number;
  subScores: SubScores;
  explanation: string;
  matchingMode: MatchingMode;
  status: MatchStatus;
  verificationQuestions: string[];
  claimantAnswers: string[];
  verificationAttempts?: number;
  advisoryEvaluation: AdvisoryEvaluation | null;
  finderDecisionNote: string | null;
  unlockedHandoffInstructions: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface NotificationItem {
  id: string;
  userId: string;
  type: NotificationType;
  title: string;
  body: string;
  relatedMatchId: string | null;
  relatedReportId: string | null;
  read: boolean;
  createdAt: string;
}
