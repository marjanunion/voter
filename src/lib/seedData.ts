import { AuditEvent, Candidate, Election, VoterProfile } from '../types';
import { enrollFingerprintTemplate } from './biometrics';

export const HERO_KIOSK_IMAGE = '/src/assets/images/hero_civic_kiosk_1797918139748.jpg';

const NOW_ISO = new Date().toISOString();

export const SEED_ELECTION: Election = {
  id: 'civic-general-2026',
  title: '2026 Municipal Council Election',
  description:
    'Select one candidate to represent Midtown & Harbor North for the four-year municipal term. Every ballot requires fingerprint verification and issues an anonymized receipt.',
  jurisdiction: 'Harborview County Election Commission',
  status: 'open',
  totalVotes: 1248,
  isPublic: true,
  createdBy: 'election-commission',
  closesAt: '2026-12-31T20:00:00Z',
  createdAt: NOW_ISO,
  updatedAt: NOW_ISO,
};

export const SEED_CANDIDATES: Candidate[] = [
  {
    id: 'elena-vance',
    electionId: 'civic-general-2026',
    name: 'Elena Vance',
    party: 'Civic Renewal',
    office: 'City Council Seat 4',
    platform: 'Expands zero-emission rapid bus corridors, protects waterfront parks, and publishes quarterly open budget ledgers.',
    portraitUrl: '/src/assets/images/candidate_elena_vance_1797918137247.jpg',
    voteCount: 412,
    displayOrder: 1,
    createdAt: NOW_ISO,
    updatedAt: NOW_ISO,
  },
  {
    id: 'marcus-chen',
    electionId: 'civic-general-2026',
    name: 'Marcus Chen',
    party: 'Independent Alliance',
    office: 'City Council Seat 4',
    platform: 'Focuses on workforce housing near transit hubs, small-business permitting reform, and resilient fiber broadband.',
    portraitUrl: '/src/assets/images/candidate_marcus_chen_1797918136818.jpg',
    voteCount: 368,
    displayOrder: 2,
    createdAt: NOW_ISO,
    updatedAt: NOW_ISO,
  },
  {
    id: 'amara-okafor',
    electionId: 'civic-general-2026',
    name: 'Amara Okafor',
    party: 'Community Forward',
    office: 'City Council Seat 4',
    platform: 'Prioritizes neighborhood clinic funding, universal after-school STEM programs, and safe pedestrian crossings.',
    portraitUrl: '/src/assets/images/candidate_amara_okafor_1797918136181.jpg',
    voteCount: 289,
    displayOrder: 3,
    createdAt: NOW_ISO,
    updatedAt: NOW_ISO,
  },
  {
    id: 'david-morales',
    electionId: 'civic-general-2026',
    name: 'David Morales',
    party: 'Fiscal Commons',
    office: 'City Council Seat 4',
    platform: 'Modernizes stormwater infrastructure, trims municipal debt ratios, and streamlines public records access.',
    portraitUrl: '/src/assets/images/candidate_david_morales_1797918136799.jpg',
    voteCount: 179,
    displayOrder: 4,
    createdAt: NOW_ISO,
    updatedAt: NOW_ISO,
  },
];

export const SEED_AUDIT_LOG: AuditEvent[] = [
  {
    id: 'evt-seed-1',
    electionId: 'civic-general-2026',
    actorId: 'precinct-desk-02',
    eventType: 'VOTE_CAST',
    verificationMethod: 'optical-sensor',
    matchScore: 96,
    summary: 'Ballot locked via optical fingerprint verification.',
    receiptHash: '8b4e2f90c71d3a55129e04f18ac7d6e3f0218a99c4d1b7e53f10a28d9c4b6e12',
    createdAt: '2026-12-21T21:14:00.000Z',
  },
  {
    id: 'evt-seed-2',
    electionId: 'civic-general-2026',
    actorId: 'precinct-desk-01',
    eventType: 'DUPLICATE_BLOCKED',
    verificationMethod: 'optical-sensor',
    matchScore: 94,
    summary: 'Repeat ballot attempt blocked by existing voter receipt lock.',
    createdAt: '2026-12-21T20:58:00.000Z',
  },
  {
    id: 'evt-seed-3',
    electionId: 'civic-general-2026',
    actorId: 'precinct-desk-03',
    eventType: 'VERIFY_OK',
    verificationMethod: 'webauthn',
    matchScore: 99,
    summary: 'Device biometric passkey matched enrolled voter roll.',
    createdAt: '2026-12-21T20:41:00.000Z',
  },
];

function makeSeedVoter(params: {
  userId: string;
  fullName: string;
  email: string;
  voterCode: string;
  district: string;
  fingerLabel: VoterProfile['fingerLabel'];
  patternType: VoterProfile['patternType'];
}): VoterProfile {
  const tpl = enrollFingerprintTemplate(params.userId, params.fingerLabel, params.patternType);
  return {
    userId: params.userId,
    fullName: params.fullName,
    email: params.email,
    voterCode: params.voterCode,
    district: params.district,
    fingerLabel: params.fingerLabel,
    patternType: tpl.patternType,
    templateHash: tpl.templateHash,
    minutiaeCount: tpl.minutiaeCount,
    qualityScore: tpl.qualityScore,
    verificationMethod: 'optical-sensor',
    status: 'enrolled',
    enrolledAt: '2026-12-21T18:00:00.000Z',
    updatedAt: '2026-12-21T18:00:00.000Z',
  };
}

export const SEED_VOTERS: VoterProfile[] = [
  makeSeedVoter({
    userId: 'voter-demo-jordan',
    fullName: 'Jordan Alvarez',
    email: 'jordan@harborview.example',
    voterCode: 'VV-4A12-8C9E',
    district: 'Maharashtra',
    fingerLabel: 'Right Index',
    patternType: 'whorl',
  }),
  makeSeedVoter({
    userId: 'voter-demo-priya',
    fullName: 'Priya Nair',
    email: 'priya@harborview.example',
    voterCode: 'VV-7F30-2B5D',
    district: 'Tamil Nadu',
    fingerLabel: 'Right Thumb',
    patternType: 'loop',
  }),
  makeSeedVoter({
    userId: 'voter-demo-samuel',
    fullName: 'Samuel Boateng',
    email: 'samuel@harborview.example',
    voterCode: 'VV-9D81-6E4F',
    district: 'West Bengal',
    fingerLabel: 'Left Index',
    patternType: 'arch',
  }),
];

