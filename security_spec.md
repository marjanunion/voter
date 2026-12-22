# VeriVote Security Specification

## 1. Data Invariants
1. **No raw biometrics**: `/voters/{userId}` stores only a SHA-256 `templateHash`, ridge pattern type, minutiae count, quality score, and optional WebAuthn credential ID.
2. **Secret ballot**: `/elections/{electionId}/ballotLocks/{voterId}` never contains `candidateId` or vote choice.
3. **One vote per verified voter per election**: Creating `ballotLocks/{voterId}` requires `voterId == request.auth.uid`, an enrolled `/voters/{uid}` document with `status == 'enrolled'`, an open election, and no pre-existing lock.
4. **Atomic tallying**: Incrementing `elections/{electionId}.totalVotes` or `candidates/{candidateId}.voteCount` requires `+1` delta and `existsAfter(.../ballotLocks/{uid})`.
5. **PII isolation**: Voter emails and biometric templates in `/voters/{userId}` are readable only by the owning user or a verified election admin.
6. **Immutable audit trail**: `/elections/{electionId}/auditLog/{eventId}` is append-only; updates and deletes are denied.
7. **Admin verification**: Admin checks strictly require `request.auth.token.email_verified == true` alongside the email string or existence in `/admins/{uid}`.

## 2. The Dirty Dozen Malicious Payloads
1. **Double-vote replay**: Second `create` to `/elections/e1/ballotLocks/{uid}` when lock already exists -> `PERMISSION_DENIED`.
2. **Tally inflation**: `update` to `/elections/e1` setting `totalVotes: existing + 5` -> `PERMISSION_DENIED`.
3. **Orphan tally increment**: `update` to `/elections/e1/candidates/c1` incrementing `voteCount` without atomic `ballotLocks/{uid}` creation -> `PERMISSION_DENIED`.
4. **Unenrolled voter ballot**: `create` to `ballotLocks/{uid}` without `/voters/{uid}` having `status == 'enrolled'` -> `PERMISSION_DENIED`.
5. **Spoofed identity lock**: `create` to `ballotLocks/otherUid` where `voterId != request.auth.uid` -> `PERMISSION_DENIED`.
6. **Ghost / shadow field**: `create` to `/voters/{uid}` containing extra field `isAdmin: true` -> `PERMISSION_DENIED`.
7. **Email spoof admin**: Request with `email: 'marjanunion@gmail.com'` and `email_verified: false` writing an election -> `PERMISSION_DENIED`.
8. **ID poisoning**: Document ID exceeding 128 chars or containing invalid symbols -> `PERMISSION_DENIED`.
9. **Ballot secrecy leak**: `create` to `ballotLocks/{uid}` containing `candidateId` -> `PERMISSION_DENIED`.
10. **PII scrape**: Non-owner `get` or `list` on `/voters/{otherUid}` -> `PERMISSION_DENIED`.
11. **Closed election vote**: `create` to `ballotLocks/{uid}` when parent election `status == 'closed'` -> `PERMISSION_DENIED`.
12. **Audit log tampering**: `update` or `delete` on `/elections/e1/auditLog/ev1` -> `PERMISSION_DENIED`.

## 3. Master Source of Truth
- Elections own Candidates, BallotLocks, and AuditLog.
- Voters own their own biometric enrollment record under `/voters/{userId}`.
- Admins control election lifecycle (`draft`/`open`/`closed`) and candidate management.
