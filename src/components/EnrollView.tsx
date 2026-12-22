import React, { useState } from 'react';
import { ArrowRight, Check, KeyRound, Lock, ShieldCheck } from 'lucide-react';
import {
  BallotLock,
  FingerLabel,
  FingerprintTemplate,
  PatternType,
  VerificationMethod,
  VoterProfile,
} from '../types';
import {
  FINGER_LABELS,
  PATTERN_TYPES,
  enrollFingerprintTemplate,
  generateVoterCode,
  validateEnrollmentInput,
} from '../lib/biometrics';
import {
  INDIA_STATES,
  INDIA_UNION_TERRITORIES,
  getRegionByName,
} from '../lib/indiaRegions';
import { FingerprintPad, ScannerState } from './FingerprintPad';
import { registerWebAuthnFingerprint } from '../lib/webauthn';

interface EnrollViewProps {
  isAdmin: boolean;
  isSignedInNonAdmin: boolean;
  signedInEmail: string | null;
  enrolledVoters: VoterProfile[];
  ballotLocksByVoter: Record<string, BallotLock>;
  webAuthnAvailable: boolean;
  onAdminSignIn: () => Promise<void>;
  onEnrollVoter: (
    profile: Omit<VoterProfile, 'enrolledAt' | 'updatedAt'>,
    template: FingerprintTemplate
  ) => Promise<void>;
  onGoToVote: (voterId?: string) => void;
}

export const EnrollView: React.FC<EnrollViewProps> = ({
  isAdmin,
  isSignedInNonAdmin,
  signedInEmail,
  enrolledVoters,
  ballotLocksByVoter,
  webAuthnAvailable,
  onAdminSignIn,
  onEnrollVoter,
  onGoToVote,
}) => {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [district, setDistrict] = useState<string>('Maharashtra');
  const [fingerLabel, setFingerLabel] = useState<FingerLabel>('Right Index');
  const [patternOverride, setPatternOverride] = useState<PatternType>('whorl');
  const [draftVoterSeed, setDraftVoterSeed] = useState(() => `voter-${Date.now()}`);
  const [scanState, setScanState] = useState<ScannerState>('idle');
  const [progress, setProgress] = useState(0);
  const [capturedTemplate, setCapturedTemplate] = useState<FingerprintTemplate | null>(null);
  const [webAuthnCredId, setWebAuthnCredId] = useState<string | undefined>(undefined);
  const [verificationMethod, setVerificationMethod] = useState<VerificationMethod>('optical-sensor');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [lastEnrolledId, setLastEnrolledId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [authorisedConfirmed, setAuthorisedConfirmed] = useState(false);

  if (!isAdmin) {
    return (
      <div className="max-w-2xl mx-auto bg-white border border-slate-200 rounded-xl p-8 sm:p-10">
        <div className="w-11 h-11 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center">
          <Lock className="w-5 h-5 text-slate-700" aria-hidden="true" />
        </div>
        <h1 className="mt-5 text-2xl font-bold tracking-tight text-slate-900">
          Admin-only hardware enrollment desk
        </h1>
        <p className="mt-2.5 text-sm text-slate-600 leading-relaxed">
          Voters do not self-enroll or sign in to vote. Only authorised election admins sign in to register voter fingerprints using polling station hardware.
        </p>

        {isSignedInNonAdmin && (
          <p
            role="alert"
            className="mt-4 text-xs text-red-800 bg-red-50 border border-red-200 rounded-lg px-4 py-2.5"
          >
            Signed in as {signedInEmail}, which is not an authorised election admin account. Enrollment hardware remains locked.
          </p>
        )}

        <div className="mt-6 pt-6 border-t border-slate-200 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => void onAdminSignIn()}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium rounded-lg bg-slate-900 text-white hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <span>Admin sign in</span>
          </button>
          <button
            type="button"
            onClick={() => onGoToVote()}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg border border-slate-300 text-slate-800 hover:bg-slate-50 transition-colors cursor-pointer"
          >
            <span>Open voting kiosk</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <p className="mt-5 text-xs text-slate-500">
          To test the voting flow right away without admin sign-in, open the voting kiosk and choose one of the {enrolledVoters.length} pre-registered demo voters.
        </p>
      </div>
    );
  }

  const getStableVoterId = (trimmedEmail: string) => {
    const code = generateVoterCode(`${draftVoterSeed}:${trimmedEmail.toLowerCase()}`);
    return {
      voterCode: code,
      userId: `voter-${code.toLowerCase()}`,
    };
  };

  const handleOpticalCapture = () => {
    setErrorMsg(null);
    setStatusMsg(null);
    const validation = validateEnrollmentInput({ fullName, email, district });
    if (!validation.valid) {
      setErrorMsg(validation.error ?? 'Check the voter details first.');
      return;
    }

    const { userId } = getStableVoterId(email.trim());
    setScanState('scanning');
    setProgress(18);
    window.setTimeout(() => setProgress(54), 220);
    window.setTimeout(() => setProgress(88), 460);
    window.setTimeout(() => {
      const tpl = enrollFingerprintTemplate(userId, fingerLabel, patternOverride);
      setCapturedTemplate(tpl);
      setVerificationMethod('optical-sensor');
      setScanState('verified');
      setProgress(100);
    }, 700);
  };

  const handleDeviceWebAuthn = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    const validation = validateEnrollmentInput({ fullName, email, district });
    if (!validation.valid) {
      setErrorMsg(validation.error ?? 'Check the voter details first.');
      return;
    }

    const { userId } = getStableVoterId(email.trim());
    setScanState('scanning');
    const result = await registerWebAuthnFingerprint({
      userId,
      email: email.trim(),
      displayName: fullName.trim(),
    });
    if (result.ok) {
      const tpl = enrollFingerprintTemplate(userId, fingerLabel, patternOverride);
      setCapturedTemplate(tpl);
      setWebAuthnCredId(result.credentialId);
      setVerificationMethod('webauthn');
      setScanState('verified');
      setStatusMsg('Device biometric passkey registered for this voter.');
    } else {
      setScanState('idle');
      setErrorMsg(result.error);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setStatusMsg(null);
    const validation = validateEnrollmentInput({ fullName, email, district });
    if (!validation.valid) {
      setErrorMsg(validation.error ?? 'Check the voter details.');
      return;
    }
    if (!capturedTemplate) {
      setErrorMsg('Capture a fingerprint scan on the hardware pad before saving.');
      return;
    }
    if (!authorisedConfirmed) {
      setErrorMsg('Confirm the voter was verified in person before adding them to the roll.');
      return;
    }

    setSaving(true);
    try {
      const { userId, voterCode } = getStableVoterId(email.trim());
      await onEnrollVoter(
        {
          userId,
          fullName: fullName.trim(),
          email: email.trim(),
          voterCode,
          district,
          fingerLabel,
          patternType: capturedTemplate.patternType,
          templateHash: capturedTemplate.templateHash,
          minutiaeCount: capturedTemplate.minutiaeCount,
          qualityScore: capturedTemplate.qualityScore,
          verificationMethod,
          webAuthnCredentialId: webAuthnCredId,
          status: 'enrolled',
        },
        capturedTemplate
      );
      setLastEnrolledId(userId);
      setStatusMsg(`Enrolled ${fullName.trim()} (${voterCode}). Ready to enroll the next voter or open the kiosk.`);

      // Reset form cleanly so the admin can enroll multiple voters in sequence
      setFullName('');
      setEmail('');
      setDraftVoterSeed(`voter-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`);
      setCapturedTemplate(null);
      setWebAuthnCredId(undefined);
      setScanState('idle');
      setProgress(0);
      setAuthorisedConfirmed(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not save enrollment.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        {/* Left column: Admin enrollment form */}
        <form
          onSubmit={handleSave}
          className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-8 flex flex-col justify-between space-y-6"
        >
          <div>
            <p className="text-xs font-medium text-emerald-700">
              Admin desk unlocked <span aria-hidden="true">·</span> Hardware enrollment active
            </p>
            <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900">
              Enroll a voter on polling hardware
            </h1>
            <p className="mt-1.5 text-sm text-slate-600">
              Enter the voter&apos;s verified details, capture their fingerprint on the sensor pad, and add their hashed template to the roll.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div>
              <label htmlFor="voter-name" className="block text-sm font-medium text-slate-800">
                Full legal name
              </label>
              <input
                id="voter-name"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Elena Rivera"
                className="mt-1.5 w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              />
            </div>
            <div>
              <label htmlFor="voter-email" className="block text-sm font-medium text-slate-800">
                Email address
              </label>
              <input
                id="voter-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="elena@harborview.example"
                className="mt-1.5 w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div>
              <label htmlFor="voter-district" className="block text-sm font-medium text-slate-800">
                State / Union Territory
              </label>
              <select
                id="voter-district"
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
                className="mt-1.5 w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                <optgroup label="States (28)">
                  {INDIA_STATES.map((s) => (
                    <option key={s.name} value={s.name}>
                      {s.name}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Union Territories (8)">
                  {INDIA_UNION_TERRITORIES.map((u) => (
                    <option key={u.name} value={u.name}>
                      {u.name}
                    </option>
                  ))}
                </optgroup>
              </select>
              {(() => {
                const region = getRegionByName(district);
                if (!region) return null;
                return (
                  <p className="mt-1.5 text-xs text-slate-500">
                    Official: <span className="font-medium text-slate-700">{region.primaryLanguages.join(', ')}</span>
                    {region.additionalLanguages.length > 0
                      ? ` · Also: ${region.additionalLanguages.join(', ')}`
                      : ''}
                  </p>
                );
              })()}
            </div>
            <div>
              <label htmlFor="finger-label" className="block text-sm font-medium text-slate-800">
                Primary finger
              </label>
              <select
                id="finger-label"
                value={fingerLabel}
                onChange={(e) => {
                  setFingerLabel(e.target.value as FingerLabel);
                  setScanState('idle');
                  setCapturedTemplate(null);
                }}
                className="mt-1.5 w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                {FINGER_LABELS.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Ridge pattern selector */}
          <div>
            <span className="block text-sm font-medium text-slate-800 mb-2">
              Ridge pattern classification
            </span>
            <div className="inline-flex flex-wrap gap-1 p-1 bg-slate-100 rounded-lg">
              {PATTERN_TYPES.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => {
                    setPatternOverride(p);
                    if (capturedTemplate && email.trim()) {
                      const { userId } = getStableVoterId(email.trim());
                      setCapturedTemplate(enrollFingerprintTemplate(userId, fingerLabel, p));
                    }
                  }}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    patternOverride === p
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {p.replace('-', ' ')}
                </button>
              ))}
            </div>
          </div>

          {capturedTemplate && (
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-600">
                <span className="font-semibold text-slate-900 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-700" aria-hidden="true" />
                  Hashed template ready
                </span>
                <span className="font-mono tabular-nums">
                  {capturedTemplate.minutiaeCount} minutiae · {capturedTemplate.qualityScore}% quality
                </span>
              </div>
              <p className="font-mono text-xs text-slate-600 break-all">
                SHA-256: {capturedTemplate.templateHash}
              </p>
            </div>
          )}

          {errorMsg && (
            <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-4 py-2.5">
              {errorMsg}
            </p>
          )}

          {statusMsg && !errorMsg && (
            <p role="status" className="text-sm text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-4 py-2.5 flex items-center gap-2">
              <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{statusMsg}</span>
            </p>
          )}

          <label className="flex items-start gap-2.5 text-xs text-slate-600 cursor-pointer">
            <input
              type="checkbox"
              checked={authorisedConfirmed}
              onChange={(e) => setAuthorisedConfirmed(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded accent-blue-700 shrink-0"
            />
            <span>
              I confirm this voter&apos;s identity and eligibility were verified on authorised enrollment hardware.
            </span>
          </label>

          <div className="pt-2 flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={saving || !capturedTemplate || !authorisedConfirmed}
              className="px-5 py-2.5 text-sm font-medium rounded-lg bg-slate-900 text-white hover:bg-slate-800 transition-colors disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap shrink-0 cursor-pointer"
            >
              {saving ? 'Saving to roll...' : 'Enroll voter'}
            </button>
            {lastEnrolledId && (
              <button
                type="button"
                onClick={() => onGoToVote(lastEnrolledId)}
                className="px-4 py-2.5 text-sm font-medium rounded-lg border border-slate-300 text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Verify at kiosk
              </button>
            )}
          </div>
        </form>

        {/* Right column: Hardware optical fingerprint capture pad */}
        <aside className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-8 flex flex-col items-center">
          <div className="w-full">
            <h2 className="text-base font-semibold text-slate-900">
              Enrollment scanner hardware
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              Have the voter press their {fingerLabel} onto the platen to extract ridge minutiae.
            </p>
          </div>

          <div className="my-auto py-8">
            <FingerprintPad
              state={scanState}
              patternType={patternOverride}
              minutiae={capturedTemplate?.points}
              label={
                scanState === 'verified'
                  ? 'Template captured'
                  : scanState === 'scanning'
                  ? 'Extracting minutiae'
                  : 'Ready to scan'
              }
              sublabel={
                scanState === 'verified'
                  ? `${fingerLabel} · ${patternOverride.replace('-', ' ')} pattern`
                  : 'Click the glass pad to capture this voter\'s print'
              }
              progress={progress}
              onScan={handleOpticalCapture}
              actionText={capturedTemplate ? 'Re-scan finger' : 'Capture fingerprint'}
            />
          </div>

          {webAuthnAvailable && (
            <div className="mt-6 pt-6 border-t border-slate-200 w-full">
              <button
                type="button"
                onClick={handleDeviceWebAuthn}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg border border-slate-300 text-slate-800 hover:bg-slate-50 transition-colors cursor-pointer"
              >
                <KeyRound className="w-4 h-4 text-slate-600" aria-hidden="true" />
                <span>Register device Touch ID / Passkey</span>
              </button>
            </div>
          )}
        </aside>
      </div>

      {/* Enrolled voter roll table (Admin only) */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-5 border-b border-slate-200 flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Enrolled voter roll</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Admin-only roster. Ballot choices are never stored on this table.
            </p>
          </div>
          <span className="font-mono tabular-nums text-xs text-slate-500">
            {enrolledVoters.length} registered
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="px-6 py-3">Voter</th>
                <th className="px-6 py-3">Code</th>
                <th className="px-6 py-3">State / UT</th>
                <th className="px-6 py-3">Official language(s)</th>
                <th className="px-6 py-3">Finger</th>
                <th className="px-6 py-3">Status</th>
                <th className="px-6 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {enrolledVoters.map((v) => {
                const hasVoted = Boolean(ballotLocksByVoter[v.userId]);
                const region = getRegionByName(v.district);
                return (
                  <tr key={v.userId} className="hover:bg-slate-50/70">
                    <td className="px-6 py-3.5">
                      <p className="font-medium text-slate-900">{v.fullName}</p>
                      <p className="text-xs text-slate-500">{v.email}</p>
                    </td>
                    <td className="px-6 py-3.5 font-mono text-xs text-slate-700 whitespace-nowrap">
                      {v.voterCode}
                    </td>
                    <td className="px-6 py-3.5 text-xs text-slate-600">{v.district}</td>
                    <td className="px-6 py-3.5 text-xs text-slate-600">
                      {region ? region.primaryLanguages.join(', ') : 'English'}
                    </td>
                    <td className="px-6 py-3.5 text-xs text-slate-600 whitespace-nowrap">
                      {v.fingerLabel}
                    </td>
                    <td className="px-6 py-3.5 text-xs font-medium whitespace-nowrap">
                      <span className={hasVoted ? 'text-emerald-700' : 'text-blue-700'}>
                        {hasVoted ? 'Has voted' : 'Ready'}
                      </span>
                    </td>
                    <td className="px-6 py-3.5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onGoToVote(v.userId)}
                        className="text-xs font-medium text-slate-700 hover:text-blue-700 underline underline-offset-4 decoration-slate-300 hover:decoration-blue-700 cursor-pointer"
                      >
                        Open at kiosk
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
