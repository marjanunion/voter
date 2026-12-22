/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  AuditEvent,
  BallotLock,
  Candidate,
  Election,
  FingerprintTemplate,
  VerificationMethod,
  VoterProfile,
} from './types';
import { buildBallotLockRecord } from './lib/biometrics';
import { isPlatformBiometricAvailable } from './lib/webauthn';
import {
  SEED_AUDIT_LOG,
  SEED_CANDIDATES,
  SEED_ELECTION,
  SEED_VOTERS,
} from './lib/seedData';
import {
  auth,
  fetchAllVotersForAdmin,
  fetchAuditLog,
  fetchElectionAndCandidates,
  recordAuditEvent,
  saveVoterProfile,
  seedElectionToFirestore,
  signInWithGoogle,
  signOutUser,
  testConnection,
} from './lib/firebase';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OverviewView } from './components/OverviewView';
import { EnrollView } from './components/EnrollView';
import { VoteView } from './components/VoteView';
import { ResultsView } from './components/ResultsView';

type TabKey = 'overview' | 'enroll' | 'vote' | 'results';

const ADMIN_EMAIL = 'marjanunion@gmail.com';
const STORAGE_KEY_LOCK_MAP = 'verivote_kiosk_ballot_locks_v1';
const STORAGE_KEY_EXTRA_VOTERS = 'verivote_kiosk_enrolled_voters_v1';
const STORAGE_KEY_EXTRA_TALLIES = 'verivote_kiosk_tallies_v1';

function createEventId(): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `evt-${Date.now()}-${rand}`;
}

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function mergeVoters(base: VoterProfile[], extra: VoterProfile[]): VoterProfile[] {
  const byId = new Map<string, VoterProfile>();
  for (const v of base) byId.set(v.userId, v);
  for (const v of extra) byId.set(v.userId, v);
  return Array.from(byId.values());
}

export default function App() {
  const [activeTab, setActiveTab] = useState<TabKey>('overview');
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [webAuthnAvailable, setWebAuthnAvailable] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [election, setElection] = useState<Election>(() => {
    const saved = loadJson<Record<string, number>>(STORAGE_KEY_EXTRA_TALLIES, {});
    const extraTotal = Object.values(saved).reduce((sum, n) => sum + n, 0);
    return { ...SEED_ELECTION, totalVotes: SEED_ELECTION.totalVotes + extraTotal };
  });
  const [candidates, setCandidates] = useState<Candidate[]>(() => {
    const saved = loadJson<Record<string, number>>(STORAGE_KEY_EXTRA_TALLIES, {});
    return SEED_CANDIDATES.map((c) => ({
      ...c,
      voteCount: c.voteCount + (saved[c.id] ?? 0),
    }));
  });
  const [voters, setVoters] = useState<VoterProfile[]>(() => {
    const saved = loadJson<VoterProfile[]>(STORAGE_KEY_EXTRA_VOTERS, []);
    return mergeVoters(SEED_VOTERS, saved);
  });
  const [selectedVoterId, setSelectedVoterId] = useState<string>(SEED_VOTERS[0].userId);
  const [templatesByVoter, setTemplatesByVoter] = useState<Record<string, FingerprintTemplate>>({});
  const [ballotLocksByVoter, setBallotLocksByVoter] = useState<Record<string, BallotLock>>(() =>
    loadJson<Record<string, BallotLock>>(STORAGE_KEY_LOCK_MAP, {})
  );
  const [auditLog, setAuditLog] = useState<AuditEvent[]>(SEED_AUDIT_LOG);
  const [cloudSynced, setCloudSynced] = useState(false);
  const [loadingCloud, setLoadingCloud] = useState(false);

  const isAdmin =
    Boolean(firebaseUser?.emailVerified) &&
    firebaseUser?.email === ADMIN_EMAIL;
  const isSignedInNonAdmin = Boolean(firebaseUser) && !isAdmin;

  // Scroll cleanly to top whenever switching views
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [activeTab]);

  // Check Firestore connectivity and platform WebAuthn support once on boot
  useEffect(() => {
    void testConnection();
    void isPlatformBiometricAvailable().then(setWebAuthnAvailable);

    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  // Load persisted Cloud Firestore records when a verified admin signs in
  useEffect(() => {
    if (!authReady || !firebaseUser) {
      setCloudSynced(false);
      return;
    }

    if (!firebaseUser.emailVerified || firebaseUser.email !== ADMIN_EMAIL) {
      setCloudSynced(false);
      setAuthError(
        'This account is not an authorised election admin. Hardware enrollment access requires an admin account.'
      );
      return;
    }

    setAuthError(null);
    let cancelled = false;

    async function loadAdminCloudState(user: User) {
      setLoadingCloud(true);
      try {
        let remoteElection = await fetchElectionAndCandidates(SEED_ELECTION.id);
        if (!remoteElection) {
          await seedElectionToFirestore(user.uid);
          remoteElection = await fetchElectionAndCandidates(SEED_ELECTION.id);
        }

        if (remoteElection && !cancelled) {
          setCloudSynced(true);
        }

        const remoteVoters = await fetchAllVotersForAdmin();
        if (!cancelled && remoteVoters.length > 0) {
          setVoters((prev) => mergeVoters(prev, remoteVoters));
        }

        if (remoteElection) {
          const logs = await fetchAuditLog(remoteElection.election.id, user.uid, true);
          if (!cancelled && logs.length > 0) {
            setAuditLog((prev) => {
              const seen = new Set(prev.map((e) => e.id));
              const fresh = logs.filter((e) => !seen.has(e.id));
              return [...fresh, ...prev].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
            });
          }
        }
      } catch (err) {
        console.error('Failed to synchronize admin records:', err);
      } finally {
        if (!cancelled) setLoadingCloud(false);
      }
    }

    void loadAdminCloudState(firebaseUser);
    return () => {
      cancelled = true;
    };
  }, [authReady, firebaseUser]);

  const handleAdminSignIn = async () => {
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Admin sign-in was canceled.'
      );
    }
  };

  const handleAdminSignOut = async () => {
    await signOutUser();
    setAuthError(null);
    setCloudSynced(false);
  };

  const handleEnrollVoter = async (
    profile: Omit<VoterProfile, 'enrolledAt' | 'updatedAt'>,
    template: FingerprintTemplate
  ) => {
    if (!isAdmin || !firebaseUser) {
      throw new Error('Only authorised election admins can enroll voters on polling hardware.');
    }

    const nowIso = new Date().toISOString();
    const isExisting = voters.some((v) => v.userId === profile.userId);
    await saveVoterProfile(profile, isExisting);

    const fullProfile: VoterProfile = {
      ...profile,
      enrolledAt: nowIso,
      updatedAt: nowIso,
    };

    setVoters((prev) => {
      const next = mergeVoters(prev, [fullProfile]);
      try {
        const extraOnly = next.filter((v) => !SEED_VOTERS.some((s) => s.userId === v.userId));
        window.localStorage.setItem(STORAGE_KEY_EXTRA_VOTERS, JSON.stringify(extraOnly));
      } catch {
        // Ignore storage quota issues
      }
      return next;
    });
    setTemplatesByVoter((prev) => ({ ...prev, [profile.userId]: template }));
    setSelectedVoterId(profile.userId);

    const enrollEvent: AuditEvent = {
      id: createEventId(),
      electionId: election.id,
      actorId: firebaseUser.uid,
      eventType: 'ENROLL',
      verificationMethod: profile.verificationMethod,
      matchScore: profile.qualityScore,
      summary: `Admin enrolled ${profile.fingerLabel} (${profile.patternType}) for ${profile.voterCode}.`,
      createdAt: nowIso,
    };
    setAuditLog((prev) => [enrollEvent, ...prev]);

    if (cloudSynced) {
      try {
        await recordAuditEvent({
          id: enrollEvent.id,
          electionId: enrollEvent.electionId,
          actorId: firebaseUser.uid,
          eventType: enrollEvent.eventType,
          verificationMethod: enrollEvent.verificationMethod,
          matchScore: enrollEvent.matchScore,
          summary: enrollEvent.summary,
        });
      } catch (err) {
        console.error('Audit log write failed:', err);
      }
    }
  };

  const handleLogAudit = async (event: {
    actorId: string;
    eventType: 'VERIFY_OK' | 'VERIFY_FAIL' | 'DUPLICATE_BLOCKED';
    verificationMethod: VerificationMethod;
    matchScore: number;
    summary: string;
  }) => {
    const newEvt: AuditEvent = {
      id: createEventId(),
      electionId: election.id,
      actorId: event.actorId,
      eventType: event.eventType,
      verificationMethod: event.verificationMethod,
      matchScore: event.matchScore,
      summary: event.summary,
      createdAt: new Date().toISOString(),
    };
    setAuditLog((prev) => [newEvt, ...prev]);

    // Persist audit events to Firestore only when a verified admin session owns actorId
    if (isAdmin && firebaseUser && cloudSynced) {
      try {
        await recordAuditEvent({
          id: newEvt.id,
          electionId: newEvt.electionId,
          actorId: firebaseUser.uid,
          eventType: newEvt.eventType,
          verificationMethod: newEvt.verificationMethod,
          matchScore: newEvt.matchScore,
          summary: newEvt.summary,
        });
      } catch (err) {
        console.error('Audit event sync failed:', err);
      }
    }
  };

  const handleCastBallot = async (params: {
    voterId: string;
    candidateId: string;
    verificationMethod: VerificationMethod;
    matchScore: number;
  }): Promise<BallotLock> => {
    const nowIso = new Date().toISOString();
    const nonce = Math.random().toString(36).slice(2) + Date.now().toString(36);
    const lock = buildBallotLockRecord({
      electionId: election.id,
      voterId: params.voterId,
      verificationMethod: params.verificationMethod,
      matchScore: params.matchScore,
      castAtIso: nowIso,
      nonce,
    });
    const auditEventId = createEventId();

    // Update per-voter lock locally so voters do not need to sign in and one-vote-per-voter persists
    setBallotLocksByVoter((prev) => {
      const next = { ...prev, [params.voterId]: lock };
      try {
        window.localStorage.setItem(STORAGE_KEY_LOCK_MAP, JSON.stringify(next));
      } catch {
        // Ignore storage quota issues
      }
      return next;
    });

    try {
      const saved = loadJson<Record<string, number>>(STORAGE_KEY_EXTRA_TALLIES, {});
      saved[params.candidateId] = (saved[params.candidateId] ?? 0) + 1;
      window.localStorage.setItem(STORAGE_KEY_EXTRA_TALLIES, JSON.stringify(saved));
    } catch {
      // Ignore storage quota issues
    }

    setElection((prev) => ({
      ...prev,
      totalVotes: prev.totalVotes + 1,
      updatedAt: nowIso,
    }));
    setCandidates((prev) =>
      prev.map((c) =>
        c.id === params.candidateId ? { ...c, voteCount: c.voteCount + 1 } : c
      )
    );
    setAuditLog((prev) => [
      {
        id: auditEventId,
        electionId: election.id,
        actorId: params.voterId,
        eventType: 'VOTE_CAST',
        verificationMethod: params.verificationMethod,
        matchScore: Math.round(params.matchScore),
        summary: 'Secret ballot recorded after fingerprint verification.',
        receiptHash: lock.receiptHash,
        createdAt: nowIso,
      },
      ...prev,
    ]);

    return lock;
  };

  const navItems: { id: TabKey; label: string }[] = [
    { id: 'overview', label: 'Overview' },
    { id: 'enroll', label: 'Enroll' },
    { id: 'vote', label: 'Vote' },
    { id: 'results', label: 'Results' },
  ];

  const votedInRollCount = voters.filter((v) => Boolean(ballotLocksByVoter[v.userId])).length;
  const currentBallotLock = ballotLocksByVoter[selectedVoterId] ?? null;

  return (
    <ErrorBoundary>
      <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
        {/* Strict 3-zone top bar contract on desktop; compact visible tab row on mobile */}
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-4 sm:gap-8">
            <button
              type="button"
              onClick={() => setActiveTab('overview')}
              className="font-display text-lg font-extrabold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
            >
              VeriVote
            </button>

            <nav
              aria-label="Primary navigation"
              className="hidden sm:flex items-center gap-6"
            >
              {navItems.map((item) => {
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-current={active ? 'page' : undefined}
                    onClick={() => setActiveTab(item.id)}
                    className={`text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer pb-0.5 ${
                      active
                        ? 'text-blue-700 border-b-2 border-blue-700'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </nav>

            <div className="shrink-0">
              {firebaseUser ? (
                <button
                  type="button"
                  onClick={handleAdminSignOut}
                  className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-300 text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Admin sign out
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleAdminSignIn}
                  className="px-4 py-2 text-xs font-medium rounded-lg bg-slate-900 text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Admin sign in
                </button>
              )}
            </div>
          </div>

          <nav
            aria-label="Mobile navigation"
            className="sm:hidden border-t border-slate-100 px-4 h-10 flex items-center justify-between gap-2"
          >
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => setActiveTab(item.id)}
                  className={`text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer px-2 py-1 ${
                    active
                      ? 'text-blue-700 border-b-2 border-blue-700'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>
        </header>

        {/* Quiet inline notice for auth errors */}
        {authError && (
          <div className="max-w-6xl w-full mx-auto px-6 pt-4">
            <p role="alert" className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-4 py-2">
              {authError}
            </p>
          </div>
        )}

        {/* Main content viewport */}
        <main className="flex-1 max-w-6xl w-full mx-auto px-6 py-10">
          {loadingCloud ? (
            <div className="space-y-6 animate-pulse">
              <div className="h-64 bg-slate-200/70 rounded-xl" />
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="h-24 bg-slate-200/70 rounded-xl" />
                <div className="h-24 bg-slate-200/70 rounded-xl" />
                <div className="h-24 bg-slate-200/70 rounded-xl" />
                <div className="h-24 bg-slate-200/70 rounded-xl" />
              </div>
            </div>
          ) : activeTab === 'overview' ? (
            <OverviewView
              election={election}
              candidateCount={candidates.length}
              enrolledCount={voters.length}
              votedInRollCount={votedInRollCount}
              isAdmin={isAdmin}
              onNavigate={(tab) => setActiveTab(tab)}
            />
          ) : activeTab === 'enroll' ? (
            <EnrollView
              isAdmin={isAdmin}
              isSignedInNonAdmin={isSignedInNonAdmin}
              signedInEmail={firebaseUser?.email ?? null}
              enrolledVoters={voters}
              ballotLocksByVoter={ballotLocksByVoter}
              webAuthnAvailable={webAuthnAvailable}
              onAdminSignIn={handleAdminSignIn}
              onEnrollVoter={handleEnrollVoter}
              onGoToVote={(voterId) => {
                if (voterId) setSelectedVoterId(voterId);
                setActiveTab('vote');
              }}
            />
          ) : activeTab === 'vote' ? (
            <VoteView
              election={election}
              candidates={candidates}
              voters={voters}
              selectedVoterId={selectedVoterId}
              onSelectVoter={setSelectedVoterId}
              enrolledTemplate={templatesByVoter[selectedVoterId] ?? null}
              ballotLocksByVoter={ballotLocksByVoter}
              webAuthnAvailable={webAuthnAvailable}
              onLogAudit={handleLogAudit}
              onCastBallot={handleCastBallot}
              onGoToResults={() => setActiveTab('results')}
            />
          ) : (
            <ResultsView
              election={election}
              candidates={candidates}
              auditLog={auditLog}
              myBallotLock={currentBallotLock}
            />
          )}
        </main>

        {/* Clean minimal footer */}
        <footer className="border-t border-slate-200 bg-white">
          <div className="max-w-6xl mx-auto px-6 py-5 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
            <p>
              Harborview County Election Commission <span aria-hidden="true">·</span> Biometric Verification Prototype
            </p>
            <p>
              {isAdmin && firebaseUser
                ? `Signed in as ${firebaseUser.email} (Admin) · Hardware enrollment unlocked`
                : 'Admin sign in unlocks hardware voter enrollment.'}
            </p>
          </div>
        </footer>
      </div>
    </ErrorBoundary>
  );
}
