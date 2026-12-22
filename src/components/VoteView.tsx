import React, { useEffect, useState } from 'react';
import { Check, KeyRound, Lock, ShieldAlert, ShieldCheck } from 'lucide-react';
import {
  BallotLock,
  Candidate,
  Election,
  FingerprintTemplate,
  MatchResult,
  VerificationMethod,
  VoterProfile,
} from '../types';
import {
  canCastBallot,
  computeWorkflowStages,
  enrollFingerprintTemplate,
  matchFingerprintTemplates,
  simulateFingerprintScan,
} from '../lib/biometrics';
import {
  SupportedLangCode,
  getDefaultLangCodeForRegion,
  getRegionByName,
  getSupportedLangCodesForRegion,
} from '../lib/indiaRegions';
import { ALL_KIOSK_LOCALES, KIOSK_LOCALES } from '../lib/i18n';
import { verifyWebAuthnFingerprint } from '../lib/webauthn';
import { FingerprintPad, ScannerState } from './FingerprintPad';

type ScanSampleMode = 'matching' | 'different-finger' | 'smudged';

interface VoteViewProps {
  election: Election;
  candidates: Candidate[];
  voters: VoterProfile[];
  selectedVoterId: string;
  onSelectVoter: (voterId: string) => void;
  enrolledTemplate: FingerprintTemplate | null;
  ballotLocksByVoter: Record<string, BallotLock>;
  webAuthnAvailable: boolean;
  onLogAudit: (event: {
    actorId: string;
    eventType: 'VERIFY_OK' | 'VERIFY_FAIL' | 'DUPLICATE_BLOCKED';
    verificationMethod: VerificationMethod;
    matchScore: number;
    summary: string;
  }) => Promise<void>;
  onCastBallot: (params: {
    voterId: string;
    candidateId: string;
    verificationMethod: VerificationMethod;
    matchScore: number;
  }) => Promise<BallotLock>;
  onGoToResults: () => void;
}

export const VoteView: React.FC<VoteViewProps> = ({
  election,
  candidates,
  voters,
  selectedVoterId,
  onSelectVoter,
  enrolledTemplate,
  ballotLocksByVoter,
  webAuthnAvailable,
  onLogAudit,
  onCastBallot,
  onGoToResults,
}) => {
  const voter = voters.find((v) => v.userId === selectedVoterId) ?? voters[0] ?? null;
  const ballotLock = voter ? ballotLocksByVoter[voter.userId] ?? null : null;

  const [langCode, setLangCode] = useState<SupportedLangCode>(() =>
    voter ? getDefaultLangCodeForRegion(voter.district) : 'en'
  );
  const [sampleMode, setSampleMode] = useState<ScanSampleMode>('matching');
  const [scanState, setScanState] = useState<ScannerState>(ballotLock ? 'verified' : 'idle');
  const [progress, setProgress] = useState(0);
  const [matchResult, setMatchResult] = useState<MatchResult | null>(null);
  const [verifiedMethod, setVerifiedMethod] = useState<VerificationMethod>('optical-sensor');
  const [probeTemplate, setProbeTemplate] = useState<FingerprintTemplate | null>(null);
  const [selectedCandidateId, setSelectedCandidateId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [duplicateAlert, setDuplicateAlert] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Reset verification state and adapt kiosk language whenever a different voter steps up
  useEffect(() => {
    setScanState(ballotLock ? 'verified' : 'idle');
    setProgress(0);
    setMatchResult(null);
    setProbeTemplate(null);
    setSelectedCandidateId(null);
    setDuplicateAlert(null);
    setErrorMsg(null);
    setSampleMode('matching');
    if (voter) {
      setLangCode(getDefaultLangCodeForRegion(voter.district));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedVoterId]);

  if (!voter) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center max-w-xl mx-auto">
        <h1 className="text-2xl font-bold text-slate-900">No enrolled voters on roll</h1>
        <p className="mt-2 text-sm text-slate-600 leading-relaxed">
          An election admin must enroll voters on the hardware enrollment desk before the polling station can verify fingerprints.
        </p>
      </div>
    );
  }

  const referenceTemplate =
    enrolledTemplate ??
    enrollFingerprintTemplate(voter.userId, voter.fingerLabel, voter.patternType);

  const handleOpticalVerify = () => {
    setErrorMsg(null);
    setDuplicateAlert(null);
    setScanState('scanning');
    setProgress(24);

    window.setTimeout(() => setProgress(61), 200);
    window.setTimeout(() => setProgress(92), 420);
    window.setTimeout(async () => {
      const scanFinger =
        sampleMode === 'different-finger' ? 'Left Thumb' : voter.fingerLabel;
      const probe = simulateFingerprintScan(voter.userId, scanFinger, sampleMode);
      const result = matchFingerprintTemplates(referenceTemplate, probe);
      setProbeTemplate(probe);
      setMatchResult(result);
      setVerifiedMethod('optical-sensor');
      setProgress(100);

      if (ballotLock && result.matched) {
        setScanState('rejected');
        const msg = `Duplicate vote blocked. Receipt ${ballotLock.receiptHash.slice(0, 12)}... is already locked for ${voter.voterCode}.`;
        setDuplicateAlert(msg);
        await onLogAudit({
          actorId: voter.userId,
          eventType: 'DUPLICATE_BLOCKED',
          verificationMethod: 'optical-sensor',
          matchScore: result.score,
          summary: `Blocked repeat ballot attempt by enrolled voter ${voter.voterCode}.`,
        });
        return;
      }

      if (result.matched) {
        setScanState('verified');
        await onLogAudit({
          actorId: voter.userId,
          eventType: 'VERIFY_OK',
          verificationMethod: 'optical-sensor',
          matchScore: result.score,
          summary: `Matched ${voter.fingerLabel} (${result.matchedPoints}/${result.totalReferencePoints} minutiae) for ${voter.voterCode}.`,
        });
      } else {
        setScanState('rejected');
        await onLogAudit({
          actorId: voter.userId,
          eventType: 'VERIFY_FAIL',
          verificationMethod: 'optical-sensor',
          matchScore: result.score,
          summary: result.reason,
        });
      }
    }, 640);
  };

  const handleWebAuthnVerify = async () => {
    if (!voter.webAuthnCredentialId) return;
    setErrorMsg(null);
    setDuplicateAlert(null);
    setScanState('scanning');
    const result = await verifyWebAuthnFingerprint(voter.webAuthnCredentialId);
    if (result.ok) {
      const syntheticMatch: MatchResult = {
        matched: true,
        score: result.score,
        matchedPoints: referenceTemplate.minutiaeCount,
        totalReferencePoints: referenceTemplate.minutiaeCount,
        reason: 'Hardware WebAuthn biometric assertion verified.',
      };
      setMatchResult(syntheticMatch);
      setVerifiedMethod('webauthn');

      if (ballotLock) {
        setScanState('rejected');
        setDuplicateAlert(
          `Duplicate vote blocked. Receipt ${ballotLock.receiptHash.slice(0, 12)}... is already recorded for ${voter.voterCode}.`
        );
        await onLogAudit({
          actorId: voter.userId,
          eventType: 'DUPLICATE_BLOCKED',
          verificationMethod: 'webauthn',
          matchScore: result.score,
          summary: `Blocked repeat vote attempt via WebAuthn passkey for ${voter.voterCode}.`,
        });
        return;
      }

      setScanState('verified');
      await onLogAudit({
        actorId: voter.userId,
        eventType: 'VERIFY_OK',
        verificationMethod: 'webauthn',
        matchScore: result.score,
        summary: `Verified via device biometric passkey for ${voter.voterCode}.`,
      });
    } else {
      setScanState('rejected');
      setErrorMsg(result.error);
    }
  };

  const ballotGate = canCastBallot(
    election.status,
    Boolean(voter),
    ballotLock,
    Boolean(matchResult?.matched)
  );

  const handleSubmitVote = async () => {
    if (!selectedCandidateId) {
      setErrorMsg('Select one candidate before casting your ballot.');
      return;
    }
    if (!ballotGate.allowed || !matchResult) {
      setErrorMsg(ballotGate.reason);
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    try {
      await onCastBallot({
        voterId: voter.userId,
        candidateId: selectedCandidateId,
        verificationMethod: verifiedMethod,
        matchScore: matchResult.score,
      });
      setSelectedCandidateId(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to record ballot.');
    } finally {
      setSubmitting(false);
    }
  };

  const copy = KIOSK_LOCALES[langCode];
  const voterRegion = getRegionByName(voter.district);
  const regionalCodes = getSupportedLangCodesForRegion(voter.district);
  const otherCodes = ALL_KIOSK_LOCALES.map((l) => l.code).filter((c) => !regionalCodes.includes(c));

  const workflowStages = computeWorkflowStages({
    isRegistered: Boolean(voter),
    scanStarted: scanState === 'scanning',
    matchChecked: Boolean(matchResult),
    matchPassed: Boolean(matchResult?.matched),
    hasVoted: Boolean(ballotLock),
    duplicateAttempted: Boolean(duplicateAlert),
  });

  return (
    <div dir={copy.dir} className="space-y-6">
      {/* Live 6-stage biometric voting pipeline */}
      <nav aria-label="Voting process steps" className="bg-white border border-slate-200 rounded-xl px-5 py-4">
        <ol className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
          {workflowStages.map((stage, idx) => {
            const labelTone =
              stage.status === 'done'
                ? 'text-emerald-700'
                : stage.status === 'blocked'
                ? 'text-red-700'
                : stage.status === 'active'
                ? 'text-blue-700'
                : 'text-slate-400';
            const barTone =
              stage.status === 'done'
                ? 'bg-emerald-600'
                : stage.status === 'blocked'
                ? 'bg-red-600'
                : stage.status === 'active'
                ? 'bg-blue-700'
                : 'bg-slate-200';
            const statusText =
              stage.status === 'done'
                ? copy.stepComplete
                : stage.status === 'blocked'
                ? copy.stepBlocked
                : stage.status === 'active'
                ? copy.stepCurrent
                : copy.stepWaiting;
            return (
              <li key={stage.number} className="min-w-0">
                <div className={`h-1 w-full rounded-full ${barTone}`} aria-hidden="true" />
                <p className="mt-2 text-xs font-semibold text-slate-900 truncate">
                  {stage.number}. {copy.steps[idx] ?? stage.title}
                </p>
                <p className={`mt-0.5 text-xs font-medium ${labelTone}`}>
                  {statusText}
                </p>
              </li>
            );
          })}
        </ol>
      </nav>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        {/* Left column: Voter selector & fingerprint verification gate */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-8 flex flex-col">
          <h1 className="text-xl font-bold text-slate-900">{copy.scannerTitle}</h1>
          <p className="mt-1 text-xs text-slate-600">
            {copy.scannerSubtitle}
          </p>

          {/* Registered voter picker (no PII emails exposed) */}
          <div className="mt-5 space-y-3">
            <div>
              <label htmlFor="kiosk-voter-select" className="block text-xs font-medium text-slate-700 mb-1.5">
                {copy.registeredVoter}
              </label>
              <select
                id="kiosk-voter-select"
                value={voter.userId}
                onChange={(e) => onSelectVoter(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                {voters.map((v) => {
                  const vVoted = Boolean(ballotLocksByVoter[v.userId]);
                  return (
                    <option key={v.userId} value={v.userId}>
                      {v.fullName} · {v.voterCode} ({vVoted ? copy.hasVoted : copy.eligible})
                    </option>
                  );
                })}
              </select>
              <p className="mt-1.5 text-xs text-slate-500">
                {voter.fingerLabel} <span aria-hidden="true">·</span> {voter.district}{' '}
                {voterRegion && (
                  <>
                    <span aria-hidden="true">·</span> {voterRegion.primaryLanguages.join(', ')}
                  </>
                )}{' '}
                <span aria-hidden="true">·</span>{' '}
                <span className={ballotLock ? 'text-emerald-700 font-medium' : 'text-blue-700 font-medium'}>
                  {ballotLock ? copy.hasVoted : copy.eligible}
                </span>
              </p>
            </div>

            <div>
              <label htmlFor="kiosk-language-select" className="block text-xs font-medium text-slate-700 mb-1.5">
                {copy.kioskLanguage}
              </label>
              <select
                id="kiosk-language-select"
                value={langCode}
                onChange={(e) => setLangCode(e.target.value as SupportedLangCode)}
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                <optgroup label={`${voter.district} & Union languages`}>
                  {regionalCodes.map((code) => {
                    const loc = KIOSK_LOCALES[code];
                    return (
                      <option key={code} value={code}>
                        {loc.nativeLabel} ({loc.englishLabel})
                      </option>
                    );
                  })}
                </optgroup>
                <optgroup label="Other scheduled languages">
                  {otherCodes.map((code) => {
                    const loc = KIOSK_LOCALES[code];
                    return (
                      <option key={code} value={code}>
                        {loc.nativeLabel} ({loc.englishLabel})
                      </option>
                    );
                  })}
                </optgroup>
              </select>
            </div>
          </div>

          {/* Sample test mode segmented selector */}
          <div className="mt-5">
            <span className="block text-xs font-medium text-slate-700 mb-2">
              {copy.testPrintLabel}
            </span>
            <div className="inline-flex w-full p-1 bg-slate-100 rounded-lg gap-1">
              {(
                [
                  ['matching', copy.enrolledPrint],
                  ['different-finger', copy.wrongFinger],
                  ['smudged', copy.smudged],
                ] as const
              ).map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => {
                    setSampleMode(mode);
                    setDuplicateAlert(null);
                  }}
                  className={`flex-1 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    sampleMode === mode
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-7 flex justify-center">
            <FingerprintPad
              state={scanState}
              patternType={voter.patternType}
              minutiae={probeTemplate?.points ?? referenceTemplate.points}
              label={
                duplicateAlert
                  ? 'Duplicate vote blocked'
                  : scanState === 'verified' && !ballotLock
                  ? 'Identity verified'
                  : scanState === 'verified' && ballotLock
                  ? 'Ballot already recorded'
                  : scanState === 'rejected'
                  ? 'Verification rejected'
                  : scanState === 'scanning'
                  ? 'Comparing minutiae'
                  : 'Scan to unlock ballot'
              }
              sublabel={
                duplicateAlert
                  ? 'Existing receipt lock prevents casting a second ballot.'
                  : matchResult
                  ? matchResult.reason
                  : `Requires ≥ 70% minutiae alignment against ${voter.fingerLabel}`
              }
              progress={progress}
              onScan={handleOpticalVerify}
              actionText={ballotLock ? copy.testDuplicateButton : copy.scanButton}
            />
          </div>

          {/* Quantitative match readout */}
          {matchResult && (
            <div className="mt-6 pt-5 border-t border-slate-200 grid grid-cols-2 gap-4 text-xs">
              <div>
                <p className="text-slate-500">Match similarity</p>
                <p
                  className={`mt-0.5 font-mono tabular-nums text-lg font-semibold ${
                    matchResult.matched && !duplicateAlert ? 'text-emerald-700' : 'text-red-700'
                  }`}
                >
                  {matchResult.score}%
                </p>
              </div>
              <div>
                <p className="text-slate-500">Aligned minutiae</p>
                <p className="mt-0.5 font-mono tabular-nums text-lg font-semibold text-slate-900">
                  {matchResult.matchedPoints}/{matchResult.totalReferencePoints}
                </p>
              </div>
            </div>
          )}

          {webAuthnAvailable && voter.webAuthnCredentialId && (
            <div className="mt-5 pt-5 border-t border-slate-200">
              <button
                type="button"
                onClick={handleWebAuthnVerify}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg border border-slate-300 text-slate-800 hover:bg-slate-50 transition-colors cursor-pointer"
              >
                <KeyRound className="w-4 h-4 text-slate-600" aria-hidden="true" />
                <span>Verify with device Touch ID / Passkey</span>
              </button>
            </div>
          )}

          {duplicateAlert && (
            <div
              role="alert"
              className="mt-5 p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 flex items-start gap-2"
            >
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{duplicateAlert}</span>
            </div>
          )}
        </section>

        {/* Right column: Ballot selection OR immutable receipt */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-8">
          {ballotLock ? (
            <div className="space-y-6">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-full bg-emerald-50 border border-emerald-200 flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-5 h-5 text-emerald-700" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-slate-900">{copy.ballotLockedTitle}</h2>
                  <p className="mt-1 text-sm text-slate-600">
                    {voter.fullName}&apos;s fingerprint verified eligibility for one ballot. The candidate choice was separated from identity to keep the vote secret.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-2">
                  <h3 className="text-xs font-semibold text-slate-900">
                    {copy.rollUpdatedTitle}
                  </h3>
                  <p className="text-xs text-slate-600">
                    Voter: <span className="font-mono text-slate-900">{voter.voterCode}</span>
                  </p>
                  <p className="text-xs text-slate-600">
                    Status: <span className="font-semibold text-emerald-700">{copy.hasVoted}</span>
                  </p>
                  <p className="text-xs text-slate-500">
                    No candidate choice is stored on this record.
                  </p>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-2">
                  <h3 className="text-xs font-semibold text-slate-900">
                    {copy.anonTallyTitle}
                  </h3>
                  <p className="text-xs text-slate-600">
                    Total recorded: <span className="font-mono tabular-nums text-slate-900">{election.totalVotes.toLocaleString()}</span>
                  </p>
                  <p className="text-xs text-slate-600">
                    Identity link: <span className="font-semibold text-emerald-700">None stored</span>
                  </p>
                  <p className="text-xs text-slate-500">
                    The private selection cannot be traced back to the voter.
                  </p>
                </div>
              </div>

              <dl className="bg-slate-50 border border-slate-200 rounded-lg divide-y divide-slate-200 text-sm">
                <div className="p-4 flex flex-col sm:flex-row sm:justify-between gap-1">
                  <dt className="text-slate-500">Election</dt>
                  <dd className="font-medium text-slate-900">{election.title}</dd>
                </div>
                <div className="p-4 flex flex-col sm:flex-row sm:justify-between gap-1">
                  <dt className="text-slate-500">Receipt SHA-256 hash</dt>
                  <dd className="font-mono text-xs text-slate-900 break-all sm:text-right">
                    {ballotLock.receiptHash}
                  </dd>
                </div>
                <div className="p-4 flex flex-col sm:flex-row sm:justify-between gap-1">
                  <dt className="text-slate-500">Verification match</dt>
                  <dd className="font-mono tabular-nums font-medium text-slate-900">
                    {ballotLock.matchScore}% · {ballotLock.verificationMethod === 'webauthn' ? 'WebAuthn passkey' : 'Optical sensor'}
                  </dd>
                </div>
                <div className="p-4 flex flex-col sm:flex-row sm:justify-between gap-1">
                  <dt className="text-slate-500">Recorded timestamp</dt>
                  <dd className="font-mono tabular-nums text-xs text-slate-700">
                    {new Date(ballotLock.castAt).toLocaleString()}
                  </dd>
                </div>
              </dl>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={onGoToResults}
                  className="px-5 py-2.5 text-sm font-medium rounded-lg bg-slate-900 text-white hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  {copy.viewResults}
                </button>
                <span className="text-xs text-slate-500">
                  Switch registered voters on the left to test per-voter limits, or tap &ldquo;{copy.testDuplicateButton}&rdquo;.
                </span>
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 className="text-xl font-bold text-slate-900">{copy.boothTitle}</h2>
                  <p className="mt-1 text-sm text-slate-600">
                    {election.title} <span aria-hidden="true">·</span> {copy.chooseOne}
                  </p>
                </div>
                <div className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 shrink-0">
                  {ballotGate.allowed ? (
                    <>
                      <Check className="w-4 h-4 text-emerald-700" aria-hidden="true" />
                      <span className="text-emerald-800">{copy.eligibleUnlocked}</span>
                    </>
                  ) : (
                    <>
                      <Lock className="w-4 h-4 text-slate-500" aria-hidden="true" />
                      <span>{copy.lockedUntilVerified}</span>
                    </>
                  )}
                </div>
              </div>

              <fieldset disabled={!ballotGate.allowed || submitting} className="space-y-3 disabled:opacity-60">
                <legend className="sr-only">Candidates for {election.title}</legend>
                {candidates.map((candidate) => {
                  const isSelected = selectedCandidateId === candidate.id;
                  return (
                    <label
                      key={candidate.id}
                      className={`flex items-start gap-4 p-4 rounded-xl border transition-colors cursor-pointer ${
                        isSelected
                          ? 'border-blue-700 bg-blue-50/40'
                          : 'border-slate-200 hover:border-slate-300 bg-white'
                      }`}
                    >
                      <input
                        type="radio"
                        name="candidate"
                        value={candidate.id}
                        checked={isSelected}
                        onChange={() => setSelectedCandidateId(candidate.id)}
                        className="mt-5 h-4 w-4 accent-blue-700 shrink-0"
                      />
                      <div className="w-16 h-16 rounded-lg overflow-hidden bg-slate-100 border border-slate-200 shrink-0">
                        <img
                          src={candidate.portraitUrl}
                          alt={`Portrait of ${candidate.name}`}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover object-top"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-base font-semibold text-slate-900">{candidate.name}</p>
                        <p className="text-xs text-slate-500">
                          {candidate.party} <span aria-hidden="true">·</span> {candidate.office}
                        </p>
                        <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
                          {candidate.platform}
                        </p>
                      </div>
                    </label>
                  );
                })}
              </fieldset>

              {errorMsg && (
                <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-4 py-2.5">
                  {errorMsg}
                </p>
              )}

              <div className="pt-4 flex flex-col sm:flex-row sm:items-center sm:justify-between sm:flex-nowrap gap-4 border-t border-slate-200">
                <p className="text-xs text-slate-500">
                  {copy.secretNote}
                </p>
                <button
                  type="button"
                  disabled={!ballotGate.allowed || !selectedCandidateId || submitting}
                  onClick={handleSubmitVote}
                  className="px-5 py-2.5 text-sm font-medium rounded-lg bg-blue-700 text-white hover:bg-blue-800 transition-colors disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {submitting ? copy.recordingBallot : copy.castBallot}
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
