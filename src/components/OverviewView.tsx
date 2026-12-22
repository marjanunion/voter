import React, { useState } from 'react';
import { ArrowRight, Search } from 'lucide-react';
import { BLUEPRINT_LIMITS, Election } from '../types';
import { HERO_KIOSK_IMAGE } from '../lib/seedData';
import {
  INDIA_REGIONS,
  INDIA_STATES,
  INDIA_UNION_TERRITORIES,
} from '../lib/indiaRegions';

interface OverviewViewProps {
  election: Election;
  candidateCount: number;
  enrolledCount: number;
  votedInRollCount: number;
  isAdmin: boolean;
  onNavigate: (tab: 'enroll' | 'vote' | 'results') => void;
}

type RegionFilter = 'all' | 'state' | 'union-territory';

export const OverviewView: React.FC<OverviewViewProps> = ({
  election,
  candidateCount,
  enrolledCount,
  votedInRollCount,
  isAdmin,
  onNavigate,
}) => {
  const [regionFilter, setRegionFilter] = useState<RegionFilter>('all');
  const [regionQuery, setRegionQuery] = useState('');

  const normalizedQuery = regionQuery.trim().toLowerCase();
  const filteredRegions = INDIA_REGIONS.filter((region) => {
    if (regionFilter !== 'all' && region.type !== regionFilter) return false;
    if (!normalizedQuery) return true;
    return (
      region.name.toLowerCase().includes(normalizedQuery) ||
      region.primaryLanguages.some((l) => l.toLowerCase().includes(normalizedQuery)) ||
      region.additionalLanguages.some((l) => l.toLowerCase().includes(normalizedQuery))
    );
  });

  return (
    <div className="space-y-10">
      {/* Split hero section */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-6 flex flex-col justify-between bg-white border border-slate-200 rounded-xl p-8">
          <div>
            <p className="text-xs font-medium text-slate-500">
              {election.jurisdiction} <span aria-hidden="true">·</span> Closes Dec 31, 2026
            </p>
            <h1 className="mt-4 text-3xl lg:text-4xl font-bold tracking-tight text-slate-900 leading-[1.12] [text-wrap:balance]">
              {election.title}
            </h1>
            <p className="mt-4 text-[15px] text-slate-600 leading-relaxed max-w-xl">
              {election.description}
            </p>
          </div>

          <div className="mt-8 pt-6 border-t border-slate-200">
            <div className="flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => onNavigate('vote')}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium rounded-lg bg-blue-700 text-white hover:bg-blue-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Go to voting kiosk</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('enroll')}
                className="text-sm font-medium text-slate-700 hover:text-slate-900 underline underline-offset-4 decoration-slate-300 hover:decoration-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Admin hardware enrollment
              </button>
            </div>
            <p className="mt-4 text-xs text-slate-500">
              Voters do not sign in to vote. {enrolledCount} enrolled voters are ready on the polling roll; admins sign in only to operate enrollment hardware.
            </p>
          </div>
        </div>

        <div className="lg:col-span-6 relative rounded-xl overflow-hidden border border-slate-200 bg-slate-200 min-h-[300px]">
          <img
            src={HERO_KIOSK_IMAGE}
            alt="Minimalist civic voting hall with an aluminum biometric fingerprint verification terminal on a pale oak desk"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
          <div
            aria-hidden="true"
            className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-slate-950/75 via-slate-950/30 to-transparent"
          />
          <div className="absolute bottom-5 left-6 right-6 text-white">
            <p className="text-sm font-semibold">Admin-Issued Enrollment Hardware</p>
            <p className="mt-0.5 text-xs text-slate-200">
              Authorized admins enroll voter fingerprints; polling stations verify identity without storing raw print images.
            </p>
          </div>
        </div>
      </section>

      {/* 4-column KPI strip below hero */}
      <section aria-label="Election summary metrics" className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Ballots recorded</p>
          <p className="mt-2 font-mono tabular-nums text-2xl font-semibold text-slate-900">
            {election.totalVotes.toLocaleString()}
          </p>
          <p className="mt-1 text-xs text-slate-500">Separated from voter roll</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Candidates on ballot</p>
          <p className="mt-2 font-mono tabular-nums text-2xl font-semibold text-slate-900">
            {candidateCount}
          </p>
          <p className="mt-1 text-xs text-slate-500">City Council Seat 4</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Enrolled voter roll</p>
          <p className="mt-2 font-mono tabular-nums text-2xl font-semibold text-slate-900">
            {enrolledCount}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {votedInRollCount} voted <span aria-hidden="true">·</span> {Math.max(0, enrolledCount - votedInRollCount)} eligible
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Match threshold</p>
          <p className="mt-2 font-mono tabular-nums text-2xl font-semibold text-slate-900">
            {BLUEPRINT_LIMITS.matchThreshold}%
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {isAdmin ? 'Admin desk unlocked' : 'Kiosk ready · no login'}
          </p>
        </div>
      </section>

      {/* 6-step verification process */}
      <section className="bg-white border border-slate-200 rounded-xl p-8">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-semibold text-slate-900">
            Six-step biometric voting process
          </h2>
          <p className="text-xs text-slate-500">
            Admin enrolls <span aria-hidden="true">·</span> Voter scans at kiosk <span aria-hidden="true">·</span> Secret ballot recorded
          </p>
        </div>

        <ol className="mt-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-6">
          {[
            {
              number: '01',
              title: 'Voter registration',
              description: 'An authorised election admin enrolls eligible voters on official scanning hardware.',
              state: isAdmin ? 'Admin unlocked' : 'Admin only',
              tone: isAdmin ? 'text-emerald-700' : 'text-blue-700',
            },
            {
              number: '02',
              title: 'Identity verification',
              description: 'At the polling station, the voter places a finger on the scanner without signing in.',
              state: 'Kiosk open',
              tone: 'text-emerald-700',
            },
            {
              number: '03',
              title: 'Identity matching',
              description: 'The system checks the fingerprint against the securely stored biometric hash.',
              state: 'Automated',
              tone: 'text-slate-600',
            },
            {
              number: '04',
              title: 'Voting eligibility',
              description: 'If identity is verified, the system checks whether the voter has already voted.',
              state: 'One vote rule',
              tone: 'text-slate-600',
            },
            {
              number: '05',
              title: 'Voting',
              description: 'The eligible voter proceeds to cast their ballot privately in the booth.',
              state: 'Secret ballot',
              tone: 'text-slate-600',
            },
            {
              number: '06',
              title: 'Record update',
              description: 'Marks that the voter has voted, without linking identity to their chosen candidate.',
              state: 'Decoupled',
              tone: 'text-slate-600',
            },
          ].map((step) => (
            <li
              key={step.number}
              className="pt-5 border-t border-slate-200 flex flex-col justify-between"
            >
              <div>
                <div className="flex items-baseline justify-between gap-3">
                  <h3 className="text-sm font-semibold text-slate-900">
                    {step.number}. {step.title}
                  </h3>
                  <span className={`text-xs font-medium shrink-0 ${step.tone}`}>
                    {step.state}
                  </span>
                </div>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                  {step.description}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      {/* India 28 States & 8 UTs Official Language Directory */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-6 sm:p-8 border-b border-slate-200 space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">
                Supported states, union territories &amp; official languages
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Hindi and English are used at the Union level, with 22 scheduled languages under the Eighth Schedule. Each state or UT selects its own administrative language(s).
              </p>
            </div>
            <span className="font-mono tabular-nums text-xs text-slate-500 shrink-0">
              {filteredRegions.length} of {INDIA_REGIONS.length}
            </span>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="inline-flex p-1 bg-slate-100 rounded-lg gap-1 w-fit">
              {(
                [
                  ['all', `All (${INDIA_REGIONS.length})`],
                  ['state', `States (${INDIA_STATES.length})`],
                  ['union-territory', `UTs (${INDIA_UNION_TERRITORIES.length})`],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setRegionFilter(key)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    regionFilter === key
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-64">
              <Search
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <label htmlFor="region-language-search" className="sr-only">
                Search state, union territory, or language
              </label>
              <input
                id="region-language-search"
                type="search"
                value={regionQuery}
                onChange={(e) => setRegionQuery(e.target.value)}
                placeholder="Search state or language..."
                className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              />
            </div>
          </div>
        </div>

        <div className="overflow-x-auto max-h-96 overflow-y-auto">
          <table className="w-full text-left text-sm">
            <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 z-10">
              <tr className="text-xs font-medium text-slate-500">
                <th className="px-6 py-3">State / UT</th>
                <th className="px-6 py-3">Type</th>
                <th className="px-6 py-3">Primary official language(s)</th>
                <th className="px-6 py-3">Additional / regional</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredRegions.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-6 py-8 text-center text-xs text-slate-500">
                    No matching states, union territories, or languages found.
                  </td>
                </tr>
              ) : (
                filteredRegions.map((region) => (
                  <tr key={region.name} className="hover:bg-slate-50/70">
                    <td className="px-6 py-3 font-medium text-slate-900 whitespace-nowrap">
                      {region.name}
                    </td>
                    <td className="px-6 py-3 text-xs text-slate-500 whitespace-nowrap">
                      {region.type === 'state' ? 'State' : 'Union Territory'}
                    </td>
                    <td className="px-6 py-3 text-xs text-slate-800">
                      {region.primaryLanguages.join(', ')}
                    </td>
                    <td className="px-6 py-3 text-xs text-slate-500">
                      {region.additionalLanguages.length > 0
                        ? region.additionalLanguages.join(', ')
                        : '—'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
