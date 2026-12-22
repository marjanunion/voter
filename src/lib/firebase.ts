import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  getAuth,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  increment,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  AuditEvent,
  BallotLock,
  Candidate,
  Election,
  VoterProfile,
} from '../types';
import { SEED_CANDIDATES, SEED_ELECTION } from './seedData';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
      return false;
    }
    // Permission denied simply confirms server round-trip succeeded.
    return true;
  }
}

export async function signInWithGoogle() {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const cred = await signInWithPopup(auth, provider);
  return cred.user;
}

export async function signOutUser() {
  await signOut(auth);
}

function toIso(value: unknown): string {
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object' && 'toDate' in value && typeof (value as { toDate: () => Date }).toDate === 'function') {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  return new Date().toISOString();
}

export async function fetchVoterProfile(uid: string): Promise<VoterProfile | null> {
  const path = `voters/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'voters', uid));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      userId: data.userId,
      fullName: data.fullName,
      email: data.email,
      voterCode: data.voterCode,
      district: data.district,
      fingerLabel: data.fingerLabel,
      patternType: data.patternType,
      templateHash: data.templateHash,
      minutiaeCount: Number(data.minutiaeCount),
      qualityScore: Number(data.qualityScore),
      verificationMethod: data.verificationMethod,
      webAuthnCredentialId: data.webAuthnCredentialId,
      status: data.status,
      enrolledAt: toIso(data.enrolledAt),
      updatedAt: toIso(data.updatedAt),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function fetchAllVotersForAdmin(): Promise<VoterProfile[]> {
  const path = 'voters';
  try {
    const q = query(collection(db, 'voters'), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        userId: data.userId,
        fullName: data.fullName,
        email: data.email,
        voterCode: data.voterCode,
        district: data.district,
        fingerLabel: data.fingerLabel,
        patternType: data.patternType,
        templateHash: data.templateHash,
        minutiaeCount: Number(data.minutiaeCount),
        qualityScore: Number(data.qualityScore),
        verificationMethod: data.verificationMethod,
        webAuthnCredentialId: data.webAuthnCredentialId,
        status: data.status,
        enrolledAt: toIso(data.enrolledAt),
        updatedAt: toIso(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveVoterProfile(
  profile: Omit<VoterProfile, 'enrolledAt' | 'updatedAt'>,
  isExisting: boolean
): Promise<void> {
  const path = `voters/${profile.userId}`;
  try {
    const ref = doc(db, 'voters', profile.userId);
    const sanitized: Record<string, unknown> = {
      fullName: profile.fullName.trim().slice(0, 80),
      district: profile.district.trim().slice(0, 60),
      fingerLabel: profile.fingerLabel,
      patternType: profile.patternType,
      templateHash: profile.templateHash.toLowerCase().slice(0, 64),
      minutiaeCount: Math.max(12, Math.min(128, Math.round(profile.minutiaeCount))),
      qualityScore: Math.max(50, Math.min(100, Math.round(profile.qualityScore))),
      verificationMethod: profile.verificationMethod,
      updatedAt: serverTimestamp(),
    };
    if (profile.webAuthnCredentialId) {
      sanitized.webAuthnCredentialId = profile.webAuthnCredentialId.slice(0, 300);
    }

    if (isExisting) {
      await updateDoc(ref, sanitized);
    } else {
      await setDoc(ref, {
        ...sanitized,
        userId: profile.userId,
        email: profile.email,
        voterCode: profile.voterCode,
        status: 'enrolled',
        enrolledAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isExisting ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function fetchElectionAndCandidates(
  electionId: string
): Promise<{ election: Election; candidates: Candidate[] } | null> {
  const path = `elections/${electionId}`;
  try {
    const elSnap = await getDoc(doc(db, 'elections', electionId));
    if (!elSnap.exists()) return null;
    const ed = elSnap.data();
    const election: Election = {
      id: elSnap.id,
      title: ed.title,
      description: ed.description,
      jurisdiction: ed.jurisdiction,
      status: ed.status,
      totalVotes: Number(ed.totalVotes ?? 0),
      isPublic: Boolean(ed.isPublic),
      createdBy: ed.createdBy,
      closesAt: ed.closesAt,
      createdAt: toIso(ed.createdAt),
      updatedAt: toIso(ed.updatedAt),
    };

    const candQuery = query(
      collection(db, 'elections', electionId, 'candidates'),
      orderBy('displayOrder', 'asc'),
      limit(20)
    );
    const candSnap = await getDocs(candQuery);
    const candidates: Candidate[] = candSnap.docs.map((d) => {
      const c = d.data();
      return {
        id: d.id,
        electionId: c.electionId,
        name: c.name,
        party: c.party,
        office: c.office,
        platform: c.platform,
        portraitUrl: c.portraitUrl ?? '',
        voteCount: Number(c.voteCount ?? 0),
        displayOrder: Number(c.displayOrder ?? 0),
        createdAt: toIso(c.createdAt),
        updatedAt: toIso(c.updatedAt),
      };
    });

    return { election, candidates };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function seedElectionToFirestore(adminUid: string): Promise<void> {
  const path = `elections/${SEED_ELECTION.id}`;
  try {
    const batch = writeBatch(db);
    const elRef = doc(db, 'elections', SEED_ELECTION.id);
    batch.set(elRef, {
      title: SEED_ELECTION.title,
      description: SEED_ELECTION.description,
      jurisdiction: SEED_ELECTION.jurisdiction,
      status: 'open',
      totalVotes: 0,
      isPublic: true,
      createdBy: adminUid,
      closesAt: SEED_ELECTION.closesAt,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    for (const c of SEED_CANDIDATES) {
      const cRef = doc(db, 'elections', SEED_ELECTION.id, 'candidates', c.id);
      batch.set(cRef, {
        electionId: SEED_ELECTION.id,
        name: c.name,
        party: c.party,
        office: c.office,
        platform: c.platform,
        portraitUrl: c.portraitUrl,
        voteCount: 0,
        displayOrder: c.displayOrder,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchMyBallotLock(
  electionId: string,
  voterId: string
): Promise<BallotLock | null> {
  const path = `elections/${electionId}/ballotLocks/${voterId}`;
  try {
    const snap = await getDoc(doc(db, 'elections', electionId, 'ballotLocks', voterId));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      electionId: d.electionId,
      voterId: d.voterId,
      receiptHash: d.receiptHash,
      verificationMethod: d.verificationMethod,
      matchScore: Number(d.matchScore),
      castAt: toIso(d.castAt),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function castBallotAtomic(params: {
  electionId: string;
  candidateId: string;
  voterId: string;
  receiptHash: string;
  verificationMethod: 'webauthn' | 'optical-sensor';
  matchScore: number;
  auditEventId: string;
}): Promise<void> {
  const path = `elections/${params.electionId}/ballotLocks/${params.voterId}`;
  try {
    const batch = writeBatch(db);

    const lockRef = doc(db, 'elections', params.electionId, 'ballotLocks', params.voterId);
    batch.set(lockRef, {
      electionId: params.electionId,
      voterId: params.voterId,
      receiptHash: params.receiptHash.slice(0, 64),
      verificationMethod: params.verificationMethod,
      matchScore: Math.max(70, Math.min(100, Math.round(params.matchScore))),
      castAt: serverTimestamp(),
    });

    const elRef = doc(db, 'elections', params.electionId);
    batch.update(elRef, {
      totalVotes: increment(1),
      updatedAt: serverTimestamp(),
    });

    const candRef = doc(db, 'elections', params.electionId, 'candidates', params.candidateId);
    batch.update(candRef, {
      voteCount: increment(1),
      updatedAt: serverTimestamp(),
    });

    const auditRef = doc(db, 'elections', params.electionId, 'auditLog', params.auditEventId);
    batch.set(auditRef, {
      electionId: params.electionId,
      actorId: params.voterId,
      eventType: 'VOTE_CAST',
      verificationMethod: params.verificationMethod,
      matchScore: Math.round(params.matchScore),
      summary: 'Secret ballot recorded after fingerprint verification.',
      receiptHash: params.receiptHash.slice(0, 64),
      createdAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function recordAuditEvent(event: Omit<AuditEvent, 'createdAt'>): Promise<void> {
  const path = `elections/${event.electionId}/auditLog/${event.id}`;
  try {
    const payload: Record<string, unknown> = {
      electionId: event.electionId,
      actorId: event.actorId,
      eventType: event.eventType,
      verificationMethod: event.verificationMethod,
      matchScore: Math.max(0, Math.min(100, Math.round(event.matchScore))),
      summary: event.summary.slice(0, 200),
      createdAt: serverTimestamp(),
    };
    if (event.receiptHash) {
      payload.receiptHash = event.receiptHash.slice(0, 64);
    }
    await setDoc(doc(db, 'elections', event.electionId, 'auditLog', event.id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchAuditLog(electionId: string, uid: string, isAdmin: boolean): Promise<AuditEvent[]> {
  const path = `elections/${electionId}/auditLog`;
  try {
    const scopedQ = isAdmin
      ? query(
          collection(db, 'elections', electionId, 'auditLog'),
          orderBy('createdAt', 'desc'),
          limit(40)
        )
      : query(
          collection(db, 'elections', electionId, 'auditLog'),
          where('actorId', '==', uid),
          limit(25)
        );
    const snap = await getDocs(scopedQ);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          electionId: data.electionId,
          actorId: data.actorId,
          eventType: data.eventType,
          verificationMethod: data.verificationMethod,
          matchScore: Number(data.matchScore ?? 0),
          summary: data.summary,
          receiptHash: data.receiptHash,
          createdAt: toIso(data.createdAt),
        } as AuditEvent;
      })
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
