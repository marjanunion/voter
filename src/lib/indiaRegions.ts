export type IndiaRegionType = 'state' | 'union-territory';

export interface IndiaRegion {
  name: string;
  type: IndiaRegionType;
  primaryLanguages: string[];
  additionalLanguages: string[];
}

export const INDIA_REGIONS: IndiaRegion[] = [
  // 28 States
  {
    name: 'Andhra Pradesh',
    type: 'state',
    primaryLanguages: ['Telugu'],
    additionalLanguages: ['Urdu', 'English'],
  },
  {
    name: 'Arunachal Pradesh',
    type: 'state',
    primaryLanguages: ['English'],
    additionalLanguages: ['Nyishi', 'Adi', 'Apatani'],
  },
  {
    name: 'Assam',
    type: 'state',
    primaryLanguages: ['Assamese'],
    additionalLanguages: ['Bodo', 'Bengali'],
  },
  {
    name: 'Bihar',
    type: 'state',
    primaryLanguages: ['Hindi'],
    additionalLanguages: ['Urdu', 'Maithili', 'Magahi'],
  },
  {
    name: 'Chhattisgarh',
    type: 'state',
    primaryLanguages: ['Hindi'],
    additionalLanguages: ['Chhattisgarhi'],
  },
  {
    name: 'Goa',
    type: 'state',
    primaryLanguages: ['Konkani'],
    additionalLanguages: ['Marathi', 'English'],
  },
  {
    name: 'Gujarat',
    type: 'state',
    primaryLanguages: ['Gujarati'],
    additionalLanguages: ['Hindi'],
  },
  {
    name: 'Haryana',
    type: 'state',
    primaryLanguages: ['Hindi'],
    additionalLanguages: ['Punjabi', 'English'],
  },
  {
    name: 'Himachal Pradesh',
    type: 'state',
    primaryLanguages: ['Hindi'],
    additionalLanguages: ['Sanskrit', 'Pahari', 'Dogri'],
  },
  {
    name: 'Jharkhand',
    type: 'state',
    primaryLanguages: ['Hindi'],
    additionalLanguages: ['Santali', 'Mundari', 'Ho', 'Urdu', 'Bengali'],
  },
  {
    name: 'Karnataka',
    type: 'state',
    primaryLanguages: ['Kannada'],
    additionalLanguages: ['Tulu', 'Konkani', 'Kodava', 'English'],
  },
  {
    name: 'Kerala',
    type: 'state',
    primaryLanguages: ['Malayalam'],
    additionalLanguages: ['English'],
  },
  {
    name: 'Madhya Pradesh',
    type: 'state',
    primaryLanguages: ['Hindi'],
    additionalLanguages: ['Regional dialects'],
  },
  {
    name: 'Maharashtra',
    type: 'state',
    primaryLanguages: ['Marathi'],
    additionalLanguages: ['Hindi', 'Urdu', 'Gujarati'],
  },
  {
    name: 'Manipur',
    type: 'state',
    primaryLanguages: ['Manipuri (Meitei)'],
    additionalLanguages: ['English'],
  },
  {
    name: 'Meghalaya',
    type: 'state',
    primaryLanguages: ['English'],
    additionalLanguages: ['Khasi', 'Garo'],
  },
  {
    name: 'Mizoram',
    type: 'state',
    primaryLanguages: ['Mizo'],
    additionalLanguages: ['English', 'Hindi'],
  },
  {
    name: 'Nagaland',
    type: 'state',
    primaryLanguages: ['English'],
    additionalLanguages: ['Naga tribal languages'],
  },
  {
    name: 'Odisha',
    type: 'state',
    primaryLanguages: ['Odia'],
    additionalLanguages: ['Santali', 'regional languages'],
  },
  {
    name: 'Punjab',
    type: 'state',
    primaryLanguages: ['Punjabi'],
    additionalLanguages: ['Hindi'],
  },
  {
    name: 'Rajasthan',
    type: 'state',
    primaryLanguages: ['Hindi'],
    additionalLanguages: ['Rajasthani dialects'],
  },
  {
    name: 'Sikkim',
    type: 'state',
    primaryLanguages: ['Nepali', 'English', 'Sikkimese', 'Lepcha'],
    additionalLanguages: ['Limbu', 'Tamang', 'Gurung'],
  },
  {
    name: 'Tamil Nadu',
    type: 'state',
    primaryLanguages: ['Tamil'],
    additionalLanguages: ['English'],
  },
  {
    name: 'Telangana',
    type: 'state',
    primaryLanguages: ['Telugu'],
    additionalLanguages: ['Urdu'],
  },
  {
    name: 'Tripura',
    type: 'state',
    primaryLanguages: ['Bengali', 'Kokborok', 'English'],
    additionalLanguages: ['Regional tribal languages'],
  },
  {
    name: 'Uttar Pradesh',
    type: 'state',
    primaryLanguages: ['Hindi'],
    additionalLanguages: ['Urdu'],
  },
  {
    name: 'Uttarakhand',
    type: 'state',
    primaryLanguages: ['Hindi'],
    additionalLanguages: ['Sanskrit', 'Garhwali', 'Kumaoni'],
  },
  {
    name: 'West Bengal',
    type: 'state',
    primaryLanguages: ['Bengali'],
    additionalLanguages: ['Nepali', 'Hindi', 'Urdu'],
  },

  // 8 Union Territories
  {
    name: 'Andaman and Nicobar Islands',
    type: 'union-territory',
    primaryLanguages: ['Hindi', 'English'],
    additionalLanguages: [],
  },
  {
    name: 'Chandigarh',
    type: 'union-territory',
    primaryLanguages: ['Hindi', 'English'],
    additionalLanguages: [],
  },
  {
    name: 'Dadra and Nagar Haveli and Daman and Diu',
    type: 'union-territory',
    primaryLanguages: ['Hindi', 'English', 'Gujarati'],
    additionalLanguages: [],
  },
  {
    name: 'Delhi',
    type: 'union-territory',
    primaryLanguages: ['Hindi', 'English'],
    additionalLanguages: ['Urdu', 'Punjabi'],
  },
  {
    name: 'Jammu and Kashmir',
    type: 'union-territory',
    primaryLanguages: ['Kashmiri', 'Dogri', 'Hindi', 'Urdu', 'English'],
    additionalLanguages: [],
  },
  {
    name: 'Ladakh',
    type: 'union-territory',
    primaryLanguages: ['Ladakhi', 'Purgi', 'Urdu', 'Hindi', 'English'],
    additionalLanguages: [],
  },
  {
    name: 'Lakshadweep',
    type: 'union-territory',
    primaryLanguages: ['English', 'Malayalam'],
    additionalLanguages: [],
  },
  {
    name: 'Puducherry',
    type: 'union-territory',
    primaryLanguages: ['Tamil', 'Telugu', 'Malayalam'],
    additionalLanguages: ['English', 'French'],
  },
];

export const INDIA_STATES: IndiaRegion[] = INDIA_REGIONS.filter((r) => r.type === 'state');
export const INDIA_UNION_TERRITORIES: IndiaRegion[] = INDIA_REGIONS.filter(
  (r) => r.type === 'union-territory'
);

export const INDIA_REGION_NAMES: string[] = INDIA_REGIONS.map((r) => r.name);

export function getRegionByName(name: string): IndiaRegion | undefined {
  return INDIA_REGIONS.find((r) => r.name.toLowerCase() === name.trim().toLowerCase());
}

export type SupportedLangCode =
  | 'en'
  | 'hi'
  | 'bn'
  | 'te'
  | 'mr'
  | 'ta'
  | 'gu'
  | 'kn'
  | 'ml'
  | 'pa'
  | 'or'
  | 'as'
  | 'ur';

const LANGUAGE_NAME_TO_CODE: Record<string, SupportedLangCode> = {
  english: 'en',
  hindi: 'hi',
  bengali: 'bn',
  telugu: 'te',
  marathi: 'mr',
  tamil: 'ta',
  gujarati: 'gu',
  kannada: 'kn',
  malayalam: 'ml',
  punjabi: 'pa',
  odia: 'or',
  assamese: 'as',
  urdu: 'ur',
};

export function getDefaultLangCodeForRegion(regionName: string): SupportedLangCode {
  const region = getRegionByName(regionName);
  if (!region) return 'en';
  for (const lang of region.primaryLanguages) {
    const code = LANGUAGE_NAME_TO_CODE[lang.toLowerCase()];
    if (code) return code;
  }
  return 'en';
}

export function getSupportedLangCodesForRegion(regionName: string): SupportedLangCode[] {
  const region = getRegionByName(regionName);
  const codes = new Set<SupportedLangCode>();
  if (region) {
    for (const lang of [...region.primaryLanguages, ...region.additionalLanguages]) {
      const code = LANGUAGE_NAME_TO_CODE[lang.toLowerCase()];
      if (code) codes.add(code);
    }
  }
  // Always keep Union official languages (Hindi & English) available
  codes.add('hi');
  codes.add('en');
  return Array.from(codes);
}
