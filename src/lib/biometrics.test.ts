import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildBallotLockRecord,
  canCastBallot,
  computeWorkflowStages,
  deterministicHexDigest,
  enrollFingerprintTemplate,
  generateVoterCode,
  matchFingerprintTemplates,
  simulateFingerprintScan,
  validateEnrollmentInput,
} from './biometrics';
import { BLUEPRINT_LIMITS } from '../types';

test('deterministicHexDigest returns 64-char lowercase hex string', () => {
  const a = deterministicHexDigest('verivote-test');
  const b = deterministicHexDigest('verivote-test');
  assert.equal(a, b);
  assert.equal(a.length, 64);
  assert.match(a, BLUEPRINT_LIMITS.hexHashPattern);
});

test('matching fingerprint scan succeeds with high minutiae similarity', () => {
  const enrolled = enrollFingerprintTemplate('voter-alice-01', 'Right Index');
  const probe = simulateFingerprintScan('voter-alice-01', 'Right Index', 'matching');
  const result = matchFingerprintTemplates(enrolled, probe);
  assert.equal(result.matched, true);
  assert.ok(result.score >= BLUEPRINT_LIMITS.matchThreshold);
  assert.ok(result.matchedPoints > 0);
});

test('different finger is rejected by matcher', () => {
  const enrolled = enrollFingerprintTemplate('voter-alice-01', 'Right Index');
  const probe = simulateFingerprintScan('voter-alice-01', 'Left Thumb', 'different-finger');
  const result = matchFingerprintTemplates(enrolled, probe);
  assert.equal(result.matched, false);
  assert.ok(result.score < BLUEPRINT_LIMITS.matchThreshold);
});

test('smudged scan below threshold is rejected', () => {
  const enrolled = enrollFingerprintTemplate('voter-bob-02', 'Right Thumb');
  const probe = simulateFingerprintScan('voter-bob-02', 'Right Thumb', 'smudged');
  const result = matchFingerprintTemplates(enrolled, probe);
  assert.equal(result.matched, false);
});

test('canCastBallot blocks duplicate votes, unenrolled voters, unverified scans, and closed elections', () => {
  const existingLock = buildBallotLockRecord({
    electionId: 'el-2026',
    voterId: 'u1',
    verificationMethod: 'optical-sensor',
    matchScore: 95,
    castAtIso: '2026-12-21T20:00:00.000Z',
    nonce: 'abc123',
  });

  assert.equal(canCastBallot('open', true, null, true).allowed, true);
  assert.equal(canCastBallot('open', true, existingLock, true).allowed, false);
  assert.equal(canCastBallot('open', false, null, true).allowed, false);
  assert.equal(canCastBallot('open', true, null, false).allowed, false);
  assert.equal(canCastBallot('closed', true, null, true).allowed, false);
  // Secret ballot invariant: receipt lock never stores candidate choice
  assert.equal('candidateId' in existingLock, false);
});

test('voter code and enrollment validation match blueprint constraints', () => {
  const code = generateVoterCode('alice@example.com');
  assert.match(code, BLUEPRINT_LIMITS.voterCodePattern);
  assert.ok(code.length >= BLUEPRINT_LIMITS.voterCodeMin && code.length <= BLUEPRINT_LIMITS.voterCodeMax);

  assert.equal(validateEnrollmentInput({ fullName: 'A', email: 'a@b.co', district: 'District 1' }).valid, false);
  assert.equal(validateEnrollmentInput({ fullName: 'Alice Smith', email: 'bad-email', district: 'District 1' }).valid, false);
  assert.equal(
    validateEnrollmentInput({ fullName: 'Alice Smith', email: 'alice@civic.org', district: 'District 1 — Harbor North' }).valid,
    true
  );
});

test('computeWorkflowStages reflects exact 6-step biometric voting lifecycle', () => {
  const unenrolled = computeWorkflowStages({
    isRegistered: false,
    scanStarted: false,
    matchChecked: false,
    matchPassed: false,
    hasVoted: false,
  });
  assert.equal(unenrolled.length, 6);
  assert.equal(unenrolled[0].status, 'active');
  assert.equal(unenrolled[5].status, 'pending');

  const mismatched = computeWorkflowStages({
    isRegistered: true,
    scanStarted: false,
    matchChecked: true,
    matchPassed: false,
    hasVoted: false,
  });
  assert.equal(mismatched[2].status, 'blocked');
  assert.equal(mismatched[4].status, 'pending');

  const eligible = computeWorkflowStages({
    isRegistered: true,
    scanStarted: false,
    matchChecked: true,
    matchPassed: true,
    hasVoted: false,
  });
  assert.equal(eligible[2].status, 'done');
  assert.equal(eligible[3].status, 'done');
  assert.equal(eligible[4].status, 'active');

  const duplicate = computeWorkflowStages({
    isRegistered: true,
    scanStarted: false,
    matchChecked: true,
    matchPassed: true,
    hasVoted: true,
    duplicateAttempted: true,
  });
  assert.equal(duplicate[3].status, 'blocked');
  assert.equal(duplicate[5].status, 'done');
});
