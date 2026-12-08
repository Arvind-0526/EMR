export interface FormHelperProfile {
  form: string;
  defaultRoute: string;
  routes: string[];
  strengthUnits: string[];
  defaultStrengthSuggestions: string[];
  doseSuggestions: string[];
  doseUnitLabel: string;
  quantitySingular: string;
  quantityPlural: string;
  countable: boolean;
}

export const MEDICATION_FORMS: string[] = [
  'Tablet',
  'Capsule',
  'Syrup',
  'Suspension',
  'Injection',
  'Drops',
  'Cream',
  'Ointment',
  'Inhaler',
  'Spray',
  'Suppository',
  'Powder',
];

export const FORM_HELPER_PROFILES: Record<string, FormHelperProfile> = {
  Tablet: {
    form: 'Tablet',
    defaultRoute: 'Oral',
    routes: ['Oral', 'Sublingual', 'Buccal'],
    strengthUnits: ['mg', 'mcg', 'g'],
    defaultStrengthSuggestions: ['500 mg', '650 mg', '250 mg', '100 mg', '50 mg', '40 mg', '20 mg', '10 mg', '5 mg', '1 mg'],
    doseSuggestions: ['½ tablet', '1 tablet', '2 tablets'],
    doseUnitLabel: 'tablets',
    quantitySingular: 'tablet',
    quantityPlural: 'tablets',
    countable: true,
  },
  Capsule: {
    form: 'Capsule',
    defaultRoute: 'Oral',
    routes: ['Oral'],
    strengthUnits: ['mg', 'mcg', 'g'],
    defaultStrengthSuggestions: ['500 mg', '250 mg', '200 mg', '100 mg', '75 mg', '20 mg'],
    doseSuggestions: ['1 capsule', '2 capsules'],
    doseUnitLabel: 'capsules',
    quantitySingular: 'capsule',
    quantityPlural: 'capsules',
    countable: true,
  },
  Syrup: {
    form: 'Syrup',
    defaultRoute: 'Oral',
    routes: ['Oral'],
    strengthUnits: ['mg/5 mL', 'mg/mL', 'mcg/5 mL'],
    defaultStrengthSuggestions: ['125 mg/5 mL', '250 mg/5 mL', '100 mg/5 mL', '50 mg/5 mL', '5 mg/5 mL', '10 mg/mL'],
    doseSuggestions: ['2.5 mL', '5 mL', '7.5 mL', '10 mL', '15 mL'],
    doseUnitLabel: 'mL',
    quantitySingular: 'mL',
    quantityPlural: 'mL',
    countable: true,
  },
  Suspension: {
    form: 'Suspension',
    defaultRoute: 'Oral',
    routes: ['Oral'],
    strengthUnits: ['mg/5 mL', 'mg/mL', 'g/5 mL'],
    defaultStrengthSuggestions: ['125 mg/5 mL', '200 mg/5 mL', '250 mg/5 mL', '400 mg/5 mL', '100 mg/mL'],
    doseSuggestions: ['2.5 mL', '5 mL', '7.5 mL', '10 mL'],
    doseUnitLabel: 'mL',
    quantitySingular: 'mL',
    quantityPlural: 'mL',
    countable: true,
  },
  Injection: {
    form: 'Injection',
    defaultRoute: 'IV',
    routes: ['IV', 'IM', 'SC', 'Intradermal'],
    strengthUnits: ['mg/mL', 'mcg/mL', 'IU/mL', 'mg/vial', 'g/vial'],
    defaultStrengthSuggestions: ['1 mg/mL', '10 mg/mL', '50 mg/mL', '500 mg/vial', '1 g/vial', '100 IU/mL', '500 mcg/mL'],
    doseSuggestions: ['0.5 mL', '1 mL', '2 mL', '5 mL', '1 vial', '10 IU'],
    doseUnitLabel: 'mL / IU / vial',
    quantitySingular: 'mL',
    quantityPlural: 'mL',
    countable: true,
  },
  Drops: {
    form: 'Drops',
    defaultRoute: 'Ophthalmic',
    routes: ['Ophthalmic', 'Otic', 'Nasal', 'Oral'],
    strengthUnits: ['%', 'mg/mL', 'mcg/mL'],
    defaultStrengthSuggestions: ['0.3%', '0.5%', '1%', '100 mg/mL'],
    doseSuggestions: ['1 drop', '2 drops', '3 drops', '0.5 mL'],
    doseUnitLabel: 'drops',
    quantitySingular: 'drop',
    quantityPlural: 'drops',
    countable: true,
  },
  Cream: {
    form: 'Cream',
    defaultRoute: 'Topical',
    routes: ['Topical', 'External'],
    strengthUnits: ['% w/w', 'mg/g'],
    defaultStrengthSuggestions: ['1% w/w', '2% w/w', '0.1% w/w', '0.05% w/w', '5% w/w'],
    doseSuggestions: ['Apply thin layer', 'Pea-sized amount', '1 FTU'],
    doseUnitLabel: 'application',
    quantitySingular: 'tube',
    quantityPlural: 'tubes',
    countable: false,
  },
  Ointment: {
    form: 'Ointment',
    defaultRoute: 'Topical',
    routes: ['Topical', 'Ophthalmic', 'Rectal'],
    strengthUnits: ['% w/w', 'mg/g'],
    defaultStrengthSuggestions: ['1% w/w', '2% w/w', '0.1% w/w', '5% w/w'],
    doseSuggestions: ['Apply thin layer', 'Pea-sized amount', '1 FTU'],
    doseUnitLabel: 'application',
    quantitySingular: 'tube',
    quantityPlural: 'tubes',
    countable: false,
  },
  Inhaler: {
    form: 'Inhaler',
    defaultRoute: 'Inhalation',
    routes: ['Inhalation'],
    strengthUnits: ['mcg/puff', 'mg/puff'],
    defaultStrengthSuggestions: ['100 mcg/puff', '200 mcg/puff', '250 mcg/puff', '50 mcg/puff'],
    doseSuggestions: ['1 puff', '2 puffs'],
    doseUnitLabel: 'puffs',
    quantitySingular: 'puff',
    quantityPlural: 'puffs',
    countable: true,
  },
  Spray: {
    form: 'Spray',
    defaultRoute: 'Nasal',
    routes: ['Nasal', 'Topical', 'Sublingual'],
    strengthUnits: ['mcg/spray', '% w/v', 'mg/spray'],
    defaultStrengthSuggestions: ['50 mcg/spray', '100 mcg/spray', '0.1% w/v', '0.05% w/v'],
    doseSuggestions: ['1 spray', '2 sprays'],
    doseUnitLabel: 'sprays',
    quantitySingular: 'spray',
    quantityPlural: 'sprays',
    countable: true,
  },
  Suppository: {
    form: 'Suppository',
    defaultRoute: 'Rectal',
    routes: ['Rectal', 'Vaginal'],
    strengthUnits: ['mg', 'g'],
    defaultStrengthSuggestions: ['100 mg', '250 mg', '500 mg', '1 g'],
    doseSuggestions: ['1 suppository', '2 suppositories'],
    doseUnitLabel: 'suppositories',
    quantitySingular: 'suppository',
    quantityPlural: 'suppositories',
    countable: true,
  },
  Powder: {
    form: 'Powder',
    defaultRoute: 'Oral',
    routes: ['Oral', 'Topical'],
    strengthUnits: ['g sachet', 'mg/sachet', '% w/w'],
    defaultStrengthSuggestions: ['21.8 g sachet', '5 g sachet', '10 g sachet'],
    doseSuggestions: ['1 sachet', '½ sachet', '1 scoop'],
    doseUnitLabel: 'sachets',
    quantitySingular: 'sachet',
    quantityPlural: 'sachets',
    countable: true,
  },
};

export const getFormHelperProfile = (form?: string): FormHelperProfile => {
  if (!form) return FORM_HELPER_PROFILES.Tablet;
  const direct = FORM_HELPER_PROFILES[form];
  if (direct) return direct;
  const foundKey = Object.keys(FORM_HELPER_PROFILES).find(
    (k) => k.toLowerCase() === form.trim().toLowerCase()
  );
  return foundKey ? FORM_HELPER_PROFILES[foundKey] : FORM_HELPER_PROFILES.Tablet;
};

export const ALL_ROUTE_OPTIONS: string[] = [
  'Oral',
  'IV',
  'IM',
  'SC',
  'Topical',
  'Inhalation',
  'Ophthalmic',
  'Otic',
  'Nasal',
  'Sublingual',
  'Rectal',
  'Vaginal',
];

export interface FrequencyPreset {
  label: string;
  timesPerDay: number | null;
  isWeekly?: boolean;
}

export const FREQUENCY_OPTIONS: FrequencyPreset[] = [
  { label: 'Once Daily', timesPerDay: 1 },
  { label: 'Twice Daily', timesPerDay: 2 },
  { label: 'Three Times Daily', timesPerDay: 3 },
  { label: 'Four Times Daily', timesPerDay: 4 },
  { label: 'Every 6 Hours', timesPerDay: 4 },
  { label: 'Every 8 Hours', timesPerDay: 3 },
  { label: 'Every 12 Hours', timesPerDay: 2 },
  { label: 'Once Weekly', timesPerDay: 1, isWeekly: true },
  { label: 'As Needed (PRN)', timesPerDay: null },
];

export const TIMING_OPTIONS: string[] = [
  'After Food',
  'Before Food',
  'With Food',
  'Before Food (Empty Stomach)',
  'Bedtime',
  'Morning',
  'Throughout Day',
  'As Needed',
];

export function isPrnOrComplexSchedule(frequency?: string): boolean {
  const q = (frequency || '').trim().toLowerCase();
  if (!q) return false;
  return q.includes('prn') || q.includes('as needed') || q.includes('sos');
}

export function getStrengthSuggestions(form: string, input: string): string[] {
  const profile = getFormHelperProfile(form);
  const trimmed = (input || '').trim();

  if (!trimmed) {
    return profile.defaultStrengthSuggestions.slice(0, 6);
  }

  const numMatch = /^(\d+(?:\.\d+)?)\s*(.*)$/.exec(trimmed);
  const results: string[] = [];

  if (numMatch) {
    const numPart = numMatch[1];
    const unitFragment = numMatch[2].toLowerCase();
    profile.strengthUnits.forEach((unit) => {
      if (!unitFragment || unit.toLowerCase().includes(unitFragment)) {
        results.push(`${numPart} ${unit}`.replace(/\s+%/, '%'));
      }
    });
  }

  profile.defaultStrengthSuggestions.forEach((preset) => {
    if (preset.toLowerCase().includes(trimmed.toLowerCase()) && !results.includes(preset)) {
      results.push(preset);
    }
  });

  return results.slice(0, 8);
}

export function getDurationSuggestions(input: string): string[] {
  const trimmed = (input || '').trim();
  const numMatch = /^(\d+)\s*(.*)$/.exec(trimmed);
  if (numMatch) {
    const n = parseInt(numMatch[1], 10);
    if (n > 0) {
      const plural = n === 1 ? '' : 's';
      const candidates = [
        `${n} Day${plural}`,
        `${n} Week${plural}`,
        `${n} Month${plural}`,
        `${n} Year${plural}`,
      ];
      const unitFilter = numMatch[2].trim().toLowerCase();
      if (!unitFilter) return candidates;
      const filtered = candidates.filter((c) => c.toLowerCase().includes(unitFilter));
      return filtered.length > 0 ? filtered : candidates;
    }
  }

  const defaults = ['3 Days', '5 Days', '1 Week', '2 Weeks', '1 Month'];
  if (!trimmed) return defaults;
  const filtered = defaults.filter((d) => d.toLowerCase().includes(trimmed.toLowerCase()));
  return filtered.length > 0 ? filtered : defaults;
}

function parseNumericDose(doseStr?: string): { amount: number; unit: string } | null {
  if (!doseStr) return null;
  let cleaned = doseStr.trim();
  if (!cleaned) return null;

  cleaned = cleaned
    .replace(/½/g, '0.5')
    .replace(/¼/g, '0.25')
    .replace(/¾/g, '0.75');

  const fractionMatch = /^(\d+)\s*\/\s*(\d+)\s*(.*)$/.exec(cleaned);
  if (fractionMatch) {
    const num = Number(fractionMatch[1]);
    const den = Number(fractionMatch[2]);
    if (den > 0) {
      return { amount: num / den, unit: fractionMatch[3].trim() };
    }
  }

  const decMatch = /^(\d+(?:\.\d+)?)\s*(.*)$/.exec(cleaned);
  if (!decMatch) return null;
  const amount = parseFloat(decMatch[1]);
  if (Number.isNaN(amount) || amount <= 0) return null;
  return { amount, unit: decMatch[2].trim() };
}

function parseFrequencySchedule(
  freqStr?: string
): { count: number; period: 'day' | 'week' } | null {
  if (!freqStr) return null;
  const q = freqStr.trim().toLowerCase();
  if (!q) return null;

  if (q.includes('prn') || q.includes('as needed') || q.includes('sos')) {
    return null;
  }
  if (q.includes('once weekly') || q.includes('weekly')) {
    return { count: 1, period: 'week' };
  }
  if (q.includes('once daily') || q === 'od' || q === '1-0-0' || q === '0-0-1') {
    return { count: 1, period: 'day' };
  }
  if (q.includes('twice daily') || q.includes('every 12 hours') || q === 'bd' || q === '1-0-1') {
    return { count: 2, period: 'day' };
  }
  if (
    q.includes('three times daily') ||
    q.includes('thrice daily') ||
    q.includes('every 8 hours') ||
    q === 'tds' ||
    q === '1-1-1'
  ) {
    return { count: 3, period: 'day' };
  }
  if (
    q.includes('four times daily') ||
    q.includes('every 6 hours') ||
    q === 'qid' ||
    q === '1-1-1-1'
  ) {
    return { count: 4, period: 'day' };
  }

  const everyHoursMatch = /every\s+(\d+)\s*h/i.exec(q);
  if (everyHoursMatch) {
    const hrs = parseInt(everyHoursMatch[1], 10);
    if (hrs > 0 && hrs <= 24) {
      return { count: Math.max(1, Math.round(24 / hrs)), period: 'day' };
    }
  }

  const timesMatch = /(\d+)\s*(?:times|x)\s*(?:a\s*)?day/i.exec(q);
  if (timesMatch) {
    const count = parseInt(timesMatch[1], 10);
    if (count > 0) return { count, period: 'day' };
  }

  return null;
}

function parseDurationDays(durStr?: string): number | null {
  if (!durStr) return null;
  const m = /^(\d+(?:\.\d+)?)\s*(day|days|d|week|weeks|wk|wks|w|month|months|mo|mos|m|year|years|yr|yrs|y)\b/i.exec(
    durStr.trim()
  );
  if (!m) return null;
  const val = parseFloat(m[1]);
  if (Number.isNaN(val) || val <= 0) return null;
  const unit = m[2].toLowerCase();
  if (unit.startsWith('d')) return val;
  if (unit.startsWith('w')) return val * 7;
  if (unit.startsWith('m')) return val * 30;
  if (unit.startsWith('y')) return val * 365;
  return null;
}

function formatTotalQuantity(total: number, doseUnit: string, form: string): string {
  const rounded = Math.round(total * 100) / 100;
  const displayNum = String(rounded);
  const profile = getFormHelperProfile(form);

  const uLower = doseUnit.toLowerCase();
  if (uLower === 'ml' || profile.doseUnitLabel === 'mL') {
    return `${displayNum} mL`;
  }
  if (uLower.startsWith('drop')) {
    return `${displayNum} ${rounded === 1 ? 'drop' : 'drops'}`;
  }
  if (uLower.startsWith('puff')) {
    return `${displayNum} ${rounded === 1 ? 'puff' : 'puffs'}`;
  }
  if (uLower.startsWith('spray')) {
    return `${displayNum} ${rounded === 1 ? 'spray' : 'sprays'}`;
  }
  if (uLower.startsWith('vial')) {
    return `${displayNum} ${rounded === 1 ? 'vial' : 'vials'}`;
  }
  if (uLower.startsWith('iu')) {
    return `${displayNum} IU`;
  }
  if (uLower.startsWith('sachet')) {
    return `${displayNum} ${rounded === 1 ? 'sachet' : 'sachets'}`;
  }
  if (uLower.startsWith('tab')) {
    return `${displayNum} ${rounded === 1 ? 'tablet' : 'tablets'}`;
  }
  if (uLower.startsWith('cap')) {
    return `${displayNum} ${rounded === 1 ? 'capsule' : 'capsules'}`;
  }

  return `${displayNum} ${rounded === 1 ? profile.quantitySingular : profile.quantityPlural}`;
}

export function calculatePrescribedQuantity(
  dose?: string,
  frequency?: string,
  duration?: string,
  form: string = 'Tablet'
): string | null {
  const profile = getFormHelperProfile(form);
  if (!profile.countable) return null;

  const parsedDose = parseNumericDose(dose);
  const parsedFreq = parseFrequencySchedule(frequency);
  const days = parseDurationDays(duration);

  if (!parsedDose || !parsedFreq || !days) return null;

  const total =
    parsedFreq.period === 'week'
      ? parsedDose.amount * parsedFreq.count * (days / 7)
      : parsedDose.amount * parsedFreq.count * days;

  if (total <= 0) return null;
  return formatTotalQuantity(total, parsedDose.unit, form);
}

export type FollowUpIntervalKey = '+3 Days' | '+5 Days' | '+1 Week' | '+2 Weeks' | '+1 Month';

export const FOLLOW_UP_INTERVALS: FollowUpIntervalKey[] = [
  '+3 Days',
  '+5 Days',
  '+1 Week',
  '+2 Weeks',
  '+1 Month',
];

export function computeFollowUpDateFromInterval(
  baseDateYmd: string,
  interval: FollowUpIntervalKey
): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec((baseDateYmd || '').trim());
  const base = m
    ? new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])))
    : new Date();

  const result = new Date(base.getTime());
  switch (interval) {
    case '+3 Days':
      result.setUTCDate(result.getUTCDate() + 3);
      break;
    case '+5 Days':
      result.setUTCDate(result.getUTCDate() + 5);
      break;
    case '+1 Week':
      result.setUTCDate(result.getUTCDate() + 7);
      break;
    case '+2 Weeks':
      result.setUTCDate(result.getUTCDate() + 14);
      break;
    case '+1 Month': {
      const targetDay = result.getUTCDate();
      result.setUTCDate(1);
      result.setUTCMonth(result.getUTCMonth() + 1);
      const maxDayInMonth = new Date(
        Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0)
      ).getUTCDate();
      result.setUTCDate(Math.min(targetDay, maxDayInMonth));
      break;
    }
  }

  const y = result.getUTCFullYear();
  const mo = String(result.getUTCMonth() + 1).padStart(2, '0');
  const d = String(result.getUTCDate()).padStart(2, '0');
  return `${y}-${mo}-${d}`;
}

