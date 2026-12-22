import React, { useState } from 'react';
import { Check, Search, ShieldAlert } from 'lucide-react';
import { AuditEvent, BallotLock, Candidate, Election } from '../types';

interface ResultsViewProps {
  election: Election;
  candidates: Candidate[];
  auditLog: AuditEvent[];
  myBallotLock: BallotLock | null;
}

const EVENT_LABELS: Record<AuditEvent['eventType'], string> = {
  ENROLL: 'Enrolled',
  VERIFY_OK: 'Verified',
  VERIFY_FAIL: 'Rejected',
  VOTE_CAST: 'Vote cast',
  DUPLICATE_BLOCKED: 'Duplicate blocked',
};

export const ResultsView: React.FC<ResultsViewProps> = ({
  election,
  candidates,
  auditLog,
  myBallotLock,
}) => {
  const [receiptQuery, setReceiptQuery] = useState(myBallotLock?.receiptHash ?? '');
  const [checkedReceipt, setCheckedReceipt] = useState<string | null>(null);

  const sortedCandidates = [...candidates].sort((a, b) => b.voteCount - a.voteCount);
  const totalCounted = Math.max(
    1,
    sortedCandidates.reduce((sum, c) => sum + c.voteCount, 0)
  );

  const normalizedQuery = checkedReceipt?.trim().toLowerCase() ?? '';
  const foundInAudit =
    normalizedQuery.length >= 8
      ? auditLog.find((evt) => evt.receiptHash?.toLowerCase().startsWith(normalizedQuery))
      : undefined;
  const matchesMyLock =
    normalizedQuery.length >= 8 &&
    myBallotLock?.receiptHash.toLowerCase().startsWith(normalizedQuery);

  const handleCheckReceipt = (e: React.FormEvent) => {
    e.preventDefault();
    setCheckedReceipt(receiptQuery);
  };

  return (
    <div className="space-y-8">
      {/* Live tallies */}
      <section className="bg-white border border-slate-200 rounded-xl p-8">
        <div className="flex flex-wrap items-baseline justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Election Results
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              {election.title} <span aria-hidden="true">·</span> {election.jurisdiction}
            </p>
          </div>
          <p className="font-mono tabular-nums text-sm text-slate-700">
            {election.totalVotes.toLocaleString()} total ballots
          </p>
        </div>

        <div className="mt-8 space-y-5">
          {sortedCandidates.map((candidate, index) => {
            const pct = (candidate.voteCount / totalCounted) * 100;
            const isLeading = index === 0 && candidate.voteCount > 0;
            return (
              <div key={candidate.id} className="space-y-2">
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-lg overflow-hidden bg-slate-100 border border-slate-200 shrink-0">
                      <img
                        src={candidate.portraitUrl}
                        alt={`Portrait of ${candidate.name}`}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover object-top"
                      />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">
                        {candidate.name}
                      </p>
                      <p className="text-xs text-slate-500 truncate">
                        {candidate.party}
                        {isLeading ? ' · Leading' : ''}
                      </p>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <p className="font-mono tabular-nums text-sm font-semibold text-slate-900">
                      {candidate.voteCount.toLocaleString()} votes
                    </p>
                    <p className="font-mono tabular-nums text-xs text-slate-500">
                      {pct.toFixed(1)}%
                    </p>
                  </div>
                </div>

                <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      isLeading ? 'bg-blue-700' : 'bg-slate-400'
                    }`}
                    style={{ width: `${Math.max(1, pct)}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Receipt verifier */}
      <section className="bg-white border border-slate-200 rounded-xl p-8">
        <h2 className="text-lg font-semibold text-slate-900">Verify ballot receipt</h2>
        <p className="mt-1 text-sm text-slate-600">
          Paste the receipt hash issued after voting to confirm it is locked in the ledger without exposing your ballot choice.
        </p>

        <form onSubmit={handleCheckReceipt} className="mt-4 flex flex-col sm:flex-row gap-3">
          <label htmlFor="receipt-lookup" className="sr-only">
            Ballot receipt SHA-256 hash
          </label>
          <input
            id="receipt-lookup"
            type="text"
            value={receiptQuery}
            onChange={(e) => setReceiptQuery(e.target.value)}
            placeholder="Paste SHA-256 receipt hash (min. 8 characters)"
            className="flex-1 px-3.5 py-2.5 font-mono text-xs bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg bg-slate-900 text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Search className="w-4 h-4" aria-hidden="true" />
            <span>Check receipt</span>
          </button>
        </form>

        {checkedReceipt !== null && (
          <div className="mt-4">
            {foundInAudit || matchesMyLock ? (
              <p className="text-sm text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-4 py-2.5 flex items-center gap-2">
                <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>
                  Receipt verified in the election lock ledger. One secret ballot was counted.
                </span>
              </p>
            ) : (
              <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-4 py-2.5 flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>
                  No matching receipt hash found in this election ledger.
                </span>
              </p>
            )}
          </div>
        )}
      </section>

      {/* Append-only audit log */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-8 py-6 border-b border-slate-200">
          <h2 className="text-lg font-semibold text-slate-900">Verification audit log</h2>
          <p className="mt-1 text-xs text-slate-500">
            Immutable record of biometric scans, accepted ballots, and blocked duplicate attempts.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                <th className="py-3 px-6">Time</th>
                <th className="py-3 px-4">Event</th>
                <th className="py-3 px-4">Sensor</th>
                <th className="py-3 px-4 text-right">Match</th>
                <th className="py-3 px-6">Summary</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {auditLog.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 px-6 text-center text-sm text-slate-500">
                    No verification events recorded yet.
                  </td>
                </tr>
              ) : (
                auditLog.map((evt) => {
                  const tone =
                    evt.eventType === 'VOTE_CAST' || evt.eventType === 'VERIFY_OK'
                      ? 'text-emerald-800'
                      : evt.eventType === 'DUPLICATE_BLOCKED' || evt.eventType === 'VERIFY_FAIL'
                      ? 'text-red-700'
                      : 'text-slate-700';
                  return (
                    <tr key={evt.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-6 font-mono tabular-nums text-xs text-slate-500 whitespace-nowrap">
                        {new Date(evt.createdAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </td>
                      <td className={`py-3 px-4 text-xs font-semibold whitespace-nowrap ${tone}`}>
                        {EVENT_LABELS[evt.eventType]}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                        {evt.verificationMethod === 'webauthn' ? 'WebAuthn' : 'Optical'}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-slate-800 whitespace-nowrap">
                        {evt.matchScore}%
                      </td>
                      <td className="py-3 px-6 text-xs text-slate-600">
                        {evt.summary}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
