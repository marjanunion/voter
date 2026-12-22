import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INDIA_REGIONS,
  INDIA_STATES,
  INDIA_UNION_TERRITORIES,
  getDefaultLangCodeForRegion,
  getRegionByName,
  getSupportedLangCodesForRegion,
} from './indiaRegions';
import { KIOSK_LOCALES } from './i18n';
import { BLUEPRINT_LIMITS } from '../types';

test('dataset contains exactly 28 states and 8 union territories', () => {
  assert.equal(INDIA_STATES.length, 28);
  assert.equal(INDIA_UNION_TERRITORIES.length, 8);
  assert.equal(INDIA_REGIONS.length, 36);
});

test('all state and union territory names satisfy Firestore district length bounds', () => {
  const unique = new Set<string>();
  for (const r of INDIA_REGIONS) {
    assert.ok(r.name.length >= BLUEPRINT_LIMITS.districtMin, `${r.name} too short`);
    assert.ok(r.name.length <= BLUEPRINT_LIMITS.districtMax, `${r.name} too long (${r.name.length})`);
    assert.equal(unique.has(r.name), false, `Duplicate region: ${r.name}`);
    unique.add(r.name);
    assert.ok(r.primaryLanguages.length >= 1, `${r.name} missing primary language`);
  }
});

test('language lookups return accurate official languages and kiosk locales', () => {
  assert.deepEqual(getRegionByName('Kerala')?.primaryLanguages, ['Malayalam']);
  assert.deepEqual(getRegionByName('Puducherry')?.primaryLanguages, ['Tamil', 'Telugu', 'Malayalam']);
  assert.deepEqual(
    getRegionByName('Dadra and Nagar Haveli and Daman and Diu')?.primaryLanguages,
    ['Hindi', 'English', 'Gujarati']
  );

  assert.equal(getDefaultLangCodeForRegion('Maharashtra'), 'mr');
  assert.equal(getDefaultLangCodeForRegion('Tamil Nadu'), 'ta');
  assert.equal(getDefaultLangCodeForRegion('West Bengal'), 'bn');
  assert.equal(getDefaultLangCodeForRegion('Uttar Pradesh'), 'hi');
  assert.equal(getDefaultLangCodeForRegion('Arunachal Pradesh'), 'en');

  const maharashtraCodes = getSupportedLangCodesForRegion('Maharashtra');
  assert.ok(maharashtraCodes.includes('mr'));
  assert.ok(maharashtraCodes.includes('hi'));
  assert.ok(maharashtraCodes.includes('ur'));
  assert.ok(maharashtraCodes.includes('en'));

  assert.equal(KIOSK_LOCALES.ur.dir, 'rtl');
  assert.equal(KIOSK_LOCALES.hi.steps.length, 6);
});
