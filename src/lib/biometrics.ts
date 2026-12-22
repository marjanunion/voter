import {
  BLUEPRINT_LIMITS,
  BallotLock,
  FingerLabel,
  FingerprintTemplate,
  MatchResult,
  MinutiaePoint,
  PatternType,
  VerificationMethod,
} from '../types';
import { INDIA_REGION_NAMES } from './indiaRegions';

export const FINGER_LABELS: FingerLabel[] = [
  'Right Index',
  'Right Thumb',
  'Left Index',
  'Left Thumb',
];

export const PATTERN_TYPES: PatternType[] = ['whorl', 'loop', 'arch', 'tented-arch'];

export const DISTRICTS = INDIA_REGION_NAMES;

/**
 * Deterministic 64-character lowercase hex digest (FNV-1a mixed 256-bit projection)
 * so unit tests in Node and browsers without secure context produce identical hashes.
 */
export function deterministicHexDigest(input: string): string {
  const seeds = [
    0x811c9dc5, 0x9e3779b9, 0x85ebca6b, 0xc2b2ae35,
    0x27d4eb2f, 0x165667b1, 0xd3a2646c, 0xfd7046c5,
  ];
  const parts: string[] = [];

  for (let s = 0; s < seeds.length; s++) {
    let h = seeds[s] >>> 0;
    for (let i = 0; i < input.length; i++) {
      h ^= input.charCodeAt(i) + s * 31 + i;
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    h ^= input.length;
    h = Math.imul(h ^ (h >>> 16), 0x45d9f3b) >>> 0;
    h = Math.imul(h ^ (h >>> 16), 0x45d9f3b) >>> 0;
    h = (h ^ (h >>> 16)) >>> 0;
    parts.push(h.toString(16).padStart(8, '0'));
  }

  return parts.join('');
}

function seededRandom(seedStr: string): () => number {
  let state = 0x12345678;
  for (let i = 0; i < seedStr.length; i++) {
    state = (Math.imul(state ^ seedStr.charCodeAt(i), 0x9e3779b1) + i) >>> 0;
  }
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function inferPatternForFinger(seed: string, fingerLabel: FingerLabel): PatternType {
  const digest = deterministicHexDigest(`${seed}:${fingerLabel}`);
  const idx = parseInt(digest.slice(0, 2), 16) % PATTERN_TYPES.length;
  return PATTERN_TYPES[idx];
}

export function generateMinutiaePoints(
  seed: string,
  fingerLabel: FingerLabel,
  count: number,
  jitter = 0
): MinutiaePoint[] {
  const rand = seededRandom(`${seed}::${fingerLabel}`);
  const points: MinutiaePoint[] = [];

  for (let i = 0; i < count; i++) {
    // Keep minutiae points neatly inside the elliptical finger ridge core
    const radius = 14 + Math.sqrt(rand()) * 31;
    const theta = rand() * Math.PI * 2;
    const baseX = 50 + Math.cos(theta) * radius * 0.85;
    const baseY = 50 + Math.sin(theta) * radius * 1.05;
    const dx = jitter > 0 ? (Math.sin(i * 17.3 + jitter * 100) * jitter) : 0;
    const dy = jitter > 0 ? (Math.cos(i * 23.1 + jitter * 100) * jitter) : 0;
    points.push({
      x: Math.max(12, Math.min(88, Math.round((baseX + dx) * 10) / 10)),
      y: Math.max(10, Math.min(90, Math.round((baseY + dy) * 10) / 10)),
      angle: Math.round(rand() * 360),
      kind: rand() > 0.48 ? 'bifurcation' : 'ridge-ending',
    });
  }

  return points;
}

export function enrollFingerprintTemplate(
  voterIdentitySeed: string,
  fingerLabel: FingerLabel,
  overridePattern?: PatternType
): FingerprintTemplate {
  const normalizedSeed = voterIdentitySeed.trim().toLowerCase();
  const digest = deterministicHexDigest(`verivote-fp-v1:${normalizedSeed}:${fingerLabel}`);
  const patternType = overridePattern ?? inferPatternForFinger(normalizedSeed, fingerLabel);
  const minutiaeCount = 24 + (parseInt(digest.slice(2, 4), 16) % 14); // 24..37 points
  const qualityScore = 88 + (parseInt(digest.slice(4, 6), 16) % 11); // 88..98
  const points = generateMinutiaePoints(normalizedSeed, fingerLabel, minutiaeCount, 0);

  return {
    fingerLabel,
    patternType,
    minutiaeCount,
    qualityScore,
    templateHash: digest,
    points,
  };
}

/**
 * Generates a voter scan sample representing either the enrolled finger
 * (small sensor pressure jitter) or a different finger (mismatch test).
 */
export function simulateFingerprintScan(
  voterIdentitySeed: string,
  scannedFingerLabel: FingerLabel,
  sampleMode: 'matching' | 'different-finger' | 'smudged'
): FingerprintTemplate {
  const normalizedSeed = voterIdentitySeed.trim().toLowerCase();
  if (sampleMode === 'matching') {
    const enrolled = enrollFingerprintTemplate(normalizedSeed, scannedFingerLabel);
    const jittered = generateMinutiaePoints(normalizedSeed, scannedFingerLabel, enrolled.minutiaeCount, 2.2);
    return {
      ...enrolled,
      qualityScore: Math.max(82, enrolled.qualityScore - 2),
      points: jittered,
    };
  }

  if (sampleMode === 'smudged') {
    const enrolled = enrollFingerprintTemplate(normalizedSeed, scannedFingerLabel);
    const heavyJitter = generateMinutiaePoints(normalizedSeed, scannedFingerLabel, enrolled.minutiaeCount, 12.5);
    return {
      ...enrolled,
      qualityScore: 54,
      points: heavyJitter,
    };
  }

  // Different finger completely changes seed + digest
  const imposterSeed = `unmatched-probe:${normalizedSeed}:other`;
  return enrollFingerprintTemplate(imposterSeed, scannedFingerLabel);
}

/**
 * Compares a live scanned template against a stored reference template using
 * spatial minutiae tolerance, ridge pattern compatibility, and digest verification.
 */
export function matchFingerprintTemplates(
  reference: Pick<FingerprintTemplate, 'templateHash' | 'patternType' | 'fingerLabel' | 'points'>,
  probe: Pick<FingerprintTemplate, 'templateHash' | 'patternType' | 'fingerLabel' | 'points'>
): MatchResult {
  if (reference.templateHash === probe.templateHash && reference.fingerLabel === probe.fingerLabel) {
    // Exact template hash match (e.g., same enrollment probe with sensor jitter)
    let spatialHits = 0;
    const total = reference.points.length || 1;
    for (const refPt of reference.points) {
      const found = probe.points.some(
        (p) => Math.hypot(p.x - refPt.x, p.y - refPt.y) <= 6.0 && p.kind === refPt.kind
      );
      if (found) spatialHits++;
    }
    const spatialRatio = spatialHits / total;
    const score = Math.min(99, Math.max(45, Math.round(spatialRatio * 98)));
    if (score >= BLUEPRINT_LIMITS.matchThreshold) {
      return {
        matched: true,
        score,
        matchedPoints: spatialHits,
        totalReferencePoints: reference.points.length,
        reason: `Verified ${reference.fingerLabel} (${reference.patternType}) with ${spatialHits}/${reference.points.length} minutiae aligned.`,
      };
    }
    return {
      matched: false,
      score,
      matchedPoints: spatialHits,
      totalReferencePoints: reference.points.length,
      reason: `Print quality too low or smudged (${score}% match; minimum ${BLUEPRINT_LIMITS.matchThreshold}% required). Please re-center your finger.`,
    };
  }

  // Non-matching template hash or different finger
  let spatialHits = 0;
  for (const refPt of reference.points) {
    const found = probe.points.some(
      (p) => Math.hypot(p.x - refPt.x, p.y - refPt.y) <= 4.5 && p.kind === refPt.kind
    );
    if (found) spatialHits++;
  }
  const ratio = spatialHits / (reference.points.length || 1);
  const patternPenalty = reference.patternType === probe.patternType ? 0 : 12;
  const fingerPenalty = reference.fingerLabel === probe.fingerLabel ? 0 : 18;
  const score = Math.max(8, Math.min(58, Math.round(ratio * 100) - patternPenalty - fingerPenalty + 12));

  return {
    matched: false,
    score,
    matchedPoints: spatialHits,
    totalReferencePoints: reference.points.length,
    reason:
      reference.fingerLabel !== probe.fingerLabel
        ? `Scanned finger (${probe.fingerLabel}) does not match enrolled ${reference.fingerLabel}.`
        : `Biometric signature mismatch (${score}% similarity; minimum ${BLUEPRINT_LIMITS.matchThreshold}% required).`,
  };
}

export function generateVoterCode(seed: string): string {
  const hex = deterministicHexDigest(`voter-code:${seed}`).toUpperCase();
  return `VV-${hex.slice(0, 4)}-${hex.slice(4, 8)}`;
}

/**
 * Generates an anonymized cryptographic ballot receipt hash that proves a vote
 * was locked without encoding the selected candidate.
 */
export function generateBallotReceiptHash(
  electionId: string,
  voterId: string,
  castAtIso: string,
  nonce: string
): string {
  return deterministicHexDigest(`receipt:${electionId}:${voterId}:${castAtIso}:${nonce}`);
}

export function canCastBallot(
  electionStatus: 'draft' | 'open' | 'closed',
  isEnrolled: boolean,
  existingLock: BallotLock | null | undefined,
  verificationPassed: boolean
): { allowed: boolean; reason: string } {
  if (electionStatus !== 'open') {
    return { allowed: false, reason: 'This election is not currently open for voting.' };
  }
  if (!isEnrolled) {
    return { allowed: false, reason: 'Enroll your fingerprint profile before casting a ballot.' };
  }
  if (existingLock) {
    return {
      allowed: false,
      reason: `Duplicate vote blocked. A ballot receipt (${existingLock.receiptHash.slice(0, 10)}...) is already recorded for this election.`,
    };
  }
  if (!verificationPassed) {
    return { allowed: false, reason: 'Fingerprint verification is required before unlocking your ballot.' };
  }
  return { allowed: true, reason: 'Identity verified. Ready to cast secret ballot.' };
}

export function validateEnrollmentInput(input: {
  fullName: string;
  email: string;
  district: string;
}): { valid: boolean; error?: string } {
  const name = input.fullName.trim();
  if (name.length < BLUEPRINT_LIMITS.fullNameMin || name.length > BLUEPRINT_LIMITS.fullNameMax) {
    return { valid: false, error: 'Enter a full legal name between 2 and 80 characters.' };
  }
  const email = input.email.trim();
  if (!email.includes('@') || !email.includes('.') || email.length > 160) {
    return { valid: false, error: 'Enter a valid email address for your voter receipt.' };
  }
  const district = input.district.trim();
  if (district.length < BLUEPRINT_LIMITS.districtMin || district.length > BLUEPRINT_LIMITS.districtMax) {
    return { valid: false, error: 'Select a valid voting district.' };
  }
  return { valid: true };
}

export function buildBallotLockRecord(params: {
  electionId: string;
  voterId: string;
  verificationMethod: VerificationMethod;
  matchScore: number;
  castAtIso: string;
  nonce: string;
}): BallotLock {
  const receiptHash = generateBallotReceiptHash(
    params.electionId,
    params.voterId,
    params.castAtIso,
    params.nonce
  );
  return {
    electionId: params.electionId,
    voterId: params.voterId,
    receiptHash,
    verificationMethod: params.verificationMethod,
    matchScore: Math.round(params.matchScore),
    castAt: params.castAtIso,
  };
}

export type WorkflowStageStatus = 'done' | 'active' | 'blocked' | 'pending';

export interface WorkflowStage {
  number: string;
  title: string;
  detail: string;
  status: WorkflowStageStatus;
}

export function computeWorkflowStages(params: {
  isRegistered: boolean;
  scanStarted: boolean;
  matchChecked: boolean;
  matchPassed: boolean;
  hasVoted: boolean;
  duplicateAttempted?: boolean;
}): WorkflowStage[] {
  const {
    isRegistered,
    scanStarted,
    matchChecked,
    matchPassed,
    hasVoted,
    duplicateAttempted = false,
  } = params;

  const regStatus: WorkflowStageStatus = isRegistered ? 'done' : 'active';

  const verifyStatus: WorkflowStageStatus = !isRegistered
    ? 'pending'
    : hasVoted || matchChecked
    ? 'done'
    : scanStarted
    ? 'active'
    : 'active';

  const matchStatus: WorkflowStageStatus = !isRegistered
    ? 'pending'
    : hasVoted && !duplicateAttempted
    ? 'done'
    : !matchChecked
    ? scanStarted
      ? 'active'
      : 'pending'
    : matchPassed
    ? 'done'
    : 'blocked';

  const eligibilityStatus: WorkflowStageStatus = hasVoted
    ? duplicateAttempted
      ? 'blocked'
      : 'done'
    : matchChecked && matchPassed
    ? 'done'
    : 'pending';

  const votingStatus: WorkflowStageStatus = hasVoted
    ? 'done'
    : matchChecked && matchPassed
    ? 'active'
    : 'pending';

  const recordStatus: WorkflowStageStatus = hasVoted ? 'done' : 'pending';

  return [
    {
      number: '01',
      title: 'Voter registration',
      detail: isRegistered
        ? 'Fingerprint enrolled via authorised process.'
        : 'Register fingerprint through authorised enrollment.',
      status: regStatus,
    },
    {
      number: '02',
      title: 'Identity verification',
      detail:
        hasVoted || matchChecked
          ? 'Fingerprint placed on polling station scanner.'
          : 'Place enrolled finger on the optical scanner.',
      status: verifyStatus,
    },
    {
      number: '03',
      title: 'Identity matching',
      detail:
        matchChecked && !matchPassed
          ? 'Fingerprint did not match stored record.'
          : matchChecked && matchPassed
          ? 'Matched against securely stored template hash.'
          : 'Checked against stored biometric record.',
      status: matchStatus,
    },
    {
      number: '04',
      title: 'Voting eligibility',
      detail: hasVoted
        ? duplicateAttempted
          ? 'Already voted — duplicate ballot blocked.'
          : 'Verified single ballot eligibility.'
        : matchChecked && matchPassed
        ? 'Confirmed not yet voted — eligible.'
        : 'Checks whether the voter has already voted.',
      status: eligibilityStatus,
    },
    {
      number: '05',
      title: 'Voting',
      detail: hasVoted
        ? 'Private ballot cast securely.'
        : matchChecked && matchPassed
        ? 'Ballot unlocked for private selection.'
        : 'Proceed to cast vote privately once eligible.',
      status: votingStatus,
    },
    {
      number: '06',
      title: 'Record update',
      detail: hasVoted
        ? 'Roll marked voted without candidate link.'
        : 'Marks voter roll separately from chosen candidate.',
      status: recordStatus,
    },
  ];
}

