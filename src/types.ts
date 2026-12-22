export type ElectionStatus = 'draft' | 'open' | 'closed';
export type FingerLabel = 'Right Index' | 'Right Thumb' | 'Left Index' | 'Left Thumb';
export type PatternType = 'whorl' | 'loop' | 'arch' | 'tented-arch';
export type VerificationMethod = 'webauthn' | 'optical-sensor';
export type VoterStatus = 'enrolled' | 'pending' | 'suspended';
export type AuditEventType =
  | 'ENROLL'
  | 'VERIFY_OK'
  | 'VERIFY_FAIL'
  | 'VOTE_CAST'
  | 'DUPLICATE_BLOCKED';

export interface Election {
  id: string;
  title: string;
  description: string;
  jurisdiction: string;
  status: ElectionStatus;
  totalVotes: number;
  isPublic: boolean;
  createdBy: string;
  closesAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface Candidate {
  id: string;
  electionId: string;
  name: string;
  party: string;
  office: string;
  platform: string;
  portraitUrl: string;
  voteCount: number;
  displayOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface VoterProfile {
  userId: string;
  fullName: string;
  email: string;
  voterCode: string;
  district: string;
  fingerLabel: FingerLabel;
  patternType: PatternType;
  templateHash: string;
  minutiaeCount: number;
  qualityScore: number;
  verificationMethod: VerificationMethod;
  webAuthnCredentialId?: string;
  status: VoterStatus;
  enrolledAt: string;
  updatedAt: string;
}

export interface BallotLock {
  electionId: string;
  voterId: string;
  receiptHash: string;
  verificationMethod: VerificationMethod;
  matchScore: number;
  castAt: string;
}

export interface AuditEvent {
  id: string;
  electionId: string;
  actorId: string;
  eventType: AuditEventType;
  verificationMethod: VerificationMethod;
  matchScore: number;
  summary: string;
  receiptHash?: string;
  createdAt: string;
}

export interface MinutiaePoint {
  x: number;
  y: number;
  angle: number;
  kind: 'ridge-ending' | 'bifurcation';
}

export interface FingerprintTemplate {
  fingerLabel: FingerLabel;
  patternType: PatternType;
  minutiaeCount: number;
  qualityScore: number;
  templateHash: string;
  points: MinutiaePoint[];
}

export interface MatchResult {
  matched: boolean;
  score: number;
  matchedPoints: number;
  totalReferencePoints: number;
  reason: string;
}

export const BLUEPRINT_LIMITS = {
  fullNameMin: 2,
  fullNameMax: 80,
  districtMin: 2,
  districtMax: 60,
  voterCodePattern: /^[A-Z0-9-]+$/,
  voterCodeMin: 6,
  voterCodeMax: 24,
  hexHashPattern: /^[a-f0-9]+$/,
  hashMin: 16,
  hashMax: 64,
  matchThreshold: 70,
  electionTitleMin: 3,
  electionTitleMax: 120,
} as const;
