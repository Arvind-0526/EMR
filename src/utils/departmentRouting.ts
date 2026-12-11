import type { Department, DoctorProfile } from '../types/admin';
import type { AppUser } from '../types/auth';
import type { Doctor } from '../types/emr';
import { SYMPTOMS_DATA } from '../data/symptoms';

const DEPARTMENT_ALIAS_MAP: Record<string, string> = {
  orthopaedics: 'orthopedics',
  orthopedics: 'orthopedics',
  ortho: 'orthopedics',
  'orthopaedics, trauma & spine': 'orthopedics',
  'orthopedics & trauma': 'orthopedics',
  paediatrics: 'pediatrics',
  pediatrics: 'pediatrics',
  paediatric: 'pediatrics',
  pediatric: 'pediatrics',
  gynaecology: 'gynecology',
  gynecology: 'gynecology',
  'obstetrics & gynecology': 'gynecology',
  'obstetrics & gynaecology': 'gynecology',
  obgyn: 'gynecology',
  'ob-gyn': 'gynecology',
  'general medicine': 'general medicine',
  'general med': 'general medicine',
  'gen-med': 'general medicine',
  'internal medicine': 'general medicine',
  general: 'general medicine',
  'plastic surgery': 'plastic surgery',
  'general surgery': 'general surgery',
  dermatology: 'dermatology',
  cardiology: 'cardiology',
  ent: 'ent',
  'ear nose throat': 'ent',
  pulmonology: 'pulmonology',
  ophthalmology: 'ophthalmology',
  gastroenterology: 'gastroenterology',
  neurology: 'neurology',
  urology: 'urology',
  dental: 'dental',
  dentistry: 'dental',
};

const STOP_WORDS = new Set([
  'and',
  'or',
  'the',
  'of',
  'in',
  'on',
  'for',
  'to',
  'with',
  'a',
  'an',
  'is',
  'are',
  'department',
  'dept',
  'chairman',
  'head',
  'clinic',
  'clinical',
  'unit',
  'center',
  'centre',
  'symptoms',
  'symptom',
  'complaint',
  'complaints',
  'pain',
  'pains',
  'ache',
  'aches',
  'unexplained',
  'problems',
  'problem',
  'issues',
  'issue',
  'care',
  'management',
  'treatment',
  'conditions',
  'related',
]);

// Canonical specialty -> clinical complaint keywords & synonyms (handles variations like "arm pain", "leg pain", "cough")
const SPECIALTY_KEYWORDS: Record<string, string[]> = {
  'general medicine': [
    'fever',
    'fevers',
    'cough',
    'cold',
    'flu',
    'viral',
    'infection',
    'infections',
    'fatigue',
    'weakness',
    'tiredness',
    'lethargy',
    'chills',
    'body pain',
    'body ache',
    'malaise',
    'headache',
    'dizziness',
    'nausea',
    'vomiting',
    'dehydration',
    'loss of appetite',
    'sore throat',
    'throat pain',
    'runny nose',
    'muscle pain',
    'general checkup',
    'checkup',
    'hypertension',
    'diabetes',
    'bp',
    'sugar',
  ],
  orthopedics: [
    'ortho',
    'orthopaedic',
    'orthopaedics',
    'orthopedic',
    'orthopedics',
    'leg pain',
    'arm pain',
    'hand pain',
    'foot pain',
    'ankle pain',
    'knee pain',
    'hip pain',
    'shoulder pain',
    'elbow pain',
    'wrist pain',
    'neck pain',
    'back pain',
    'lower back pain',
    'joint pain',
    'bone pain',
    'leg',
    'arm',
    'knee',
    'ankle',
    'foot',
    'shoulder',
    'elbow',
    'wrist',
    'hip',
    'spine',
    'spinal',
    'back',
    'bone',
    'joint',
    'joints',
    'fracture',
    'fractures',
    'broken',
    'sprain',
    'strain',
    'dislocation',
    'trauma',
    'injury',
    'swelling',
    'arthritis',
    'ligament',
    'tendon',
    'sciatica',
    'slip disc',
    'posture',
  ],
  'plastic surgery': [
    'plastic',
    'reconstructive',
    'cosmetic',
    'burn',
    'burns',
    'scar',
    'scars',
    'keloid',
    'graft',
    'skin graft',
    'cleft',
    'laceration',
    'suturing',
    'facial trauma',
    'hand surgery',
    'deformity',
    'wound closure',
  ],
  'general surgery': [
    'surgery',
    'surgical',
    'wound',
    'abscess',
    'hernia',
    'appendix',
    'appendicitis',
    'gallbladder',
    'lump',
    'ulcer',
    'pile',
    'piles',
    'fissure',
    'fistula',
  ],
  cardiology: [
    'cardiac',
    'heart',
    'chest pain',
    'chest tightness',
    'palpitation',
    'palpitations',
    'angina',
    'arrhythmia',
    'blood pressure',
    'hypertension',
    'cardiovascular',
  ],
  pulmonology: [
    'lung',
    'lungs',
    'breathing',
    'shortness of breath',
    'breathlessness',
    'wheezing',
    'asthma',
    'bronchitis',
    'pneumonia',
    'chest congestion',
    'phlegm',
    'cough',
    'dry cough',
    'productive cough',
  ],
  dermatology: [
    'skin',
    'rash',
    'rashes',
    'itching',
    'itchy',
    'allergy',
    'fungal',
    'acne',
    'eczema',
    'psoriasis',
    'hives',
    'dermatitis',
    'hair loss',
    'dandruff',
  ],
  ent: [
    'ear',
    'ear pain',
    'hearing',
    'tinnitus',
    'nose',
    'nasal',
    'sinus',
    'sinusitis',
    'throat',
    'sore throat',
    'tonsil',
    'tonsils',
    'vertigo',
    'runny nose',
    'hoarseness',
  ],
  gastroenterology: [
    'stomach',
    'stomach pain',
    'abdominal',
    'abdominal pain',
    'acidity',
    'acid reflux',
    'heartburn',
    'constipation',
    'diarrhea',
    'loose motion',
    'indigestion',
    'gas',
    'bloating',
    'gastric',
    'ulcer',
    'liver',
    'jaundice',
  ],
  neurology: [
    'neuro',
    'brain',
    'nerve',
    'migraine',
    'seizure',
    'seizures',
    'fits',
    'numbness',
    'tingling',
    'tremor',
    'tremors',
    'paralysis',
    'stroke',
    'vertigo',
    'memory',
  ],
  ophthalmology: [
    'eye',
    'eyes',
    'vision',
    'blurred vision',
    'red eye',
    'eye pain',
    'watery eyes',
    'cataract',
    'conjunctivitis',
  ],
  urology: [
    'urine',
    'urinary',
    'urination',
    'burning urination',
    'kidney',
    'kidney stone',
    'bladder',
    'prostate',
    'uti',
  ],
  gynecology: [
    'gynec',
    'menstrual',
    'period',
    'periods',
    'pregnancy',
    'pregnant',
    'pcos',
    'pelvic',
    'uterus',
    'ovary',
  ],
  pediatrics: [
    'pediatric',
    'paediatric',
    'child',
    'infant',
    'baby',
    'newborn',
    'colic',
    'vaccination',
    'pediatric fever',
  ],
  dental: [
    'tooth',
    'teeth',
    'toothache',
    'tooth pain',
    'gum',
    'gums',
    'bleeding gums',
    'jaw',
    'jaw swelling',
    'cavity',
    'dental',
  ],
};

export function normalizeDepartmentName(name?: string | null): string {
  const cleaned = String(name || '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return '';
  if (DEPARTMENT_ALIAS_MAP[cleaned]) return DEPARTMENT_ALIAS_MAP[cleaned];

  // Partial canonical detection for custom names like "Dept of Orthopaedics" or "General Medicine OPD"
  if (cleaned.includes('orthopaed') || cleaned.includes('orthoped') || cleaned === 'ortho') {
    return 'orthopedics';
  }
  if (cleaned.includes('paediatric') || cleaned.includes('pediatric')) {
    return 'pediatrics';
  }
  if (cleaned.includes('gynaec') || cleaned.includes('gynec')) {
    return 'gynecology';
  }
  if (cleaned.includes('general medicine') || cleaned === 'general' || cleaned === 'gen-med') {
    return 'general medicine';
  }
  if (cleaned.includes('plastic surgery')) {
    return 'plastic surgery';
  }
  return cleaned;
}

export function departmentsMatch(a?: string | null, b?: string | null): boolean {
  const rawA = String(a || '').toLowerCase().replace(/\s+/g, ' ').trim();
  const rawB = String(b || '').toLowerCase().replace(/\s+/g, ' ').trim();
  if (!rawA || !rawB) return false;
  if (rawA === rawB) return true;
  return normalizeDepartmentName(rawA) === normalizeDepartmentName(rawB);
}

function stemWord(word: string): string {
  if (word.length > 4 && word.endsWith('ies')) return `${word.slice(0, -3)}y`;
  if (word.length > 4 && word.endsWith('es')) return word.slice(0, -2);
  if (word.length > 3 && word.endsWith('s') && !word.endsWith('ss')) return word.slice(0, -1);
  return word;
}

function tokenizeText(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t));
}

function phraseOrTokenMatches(queryText: string, queryTokens: string[], targetText: string): number {
  const targetLower = targetText.toLowerCase();
  const targetTokens = tokenizeText(targetLower);
  if (!targetLower.trim()) return 0;

  let score = 0;

  // Exact multi-word complaint phrase inside target text
  const cleanedQuery = queryText.toLowerCase().trim();
  if (cleanedQuery.length >= 3 && targetLower.includes(cleanedQuery)) {
    score += 12;
  }

  // Word-level & stem-level overlap
  for (const qt of queryTokens) {
    const qStem = stemWord(qt);
    let bestTokenScore = 0;
    for (const tt of targetTokens) {
      const tStem = stemWord(tt);
      if (qt === tt || qStem === tStem) {
        bestTokenScore = Math.max(bestTokenScore, 6);
      } else if (qt.length >= 3 && (tt.startsWith(qt) || qt.startsWith(tt) || tt.includes(qt))) {
        bestTokenScore = Math.max(bestTokenScore, 4);
      }
    }
    score += bestTokenScore;
  }

  return score;
}

export interface DepartmentMemberSummary {
  id: string;
  name: string;
  role: string;
  department: string;
  specialization?: string;
  room?: string;
  phone?: string;
  status?: string;
  isDoctor: boolean;
}

/**
 * Collects deduplicated doctors & non-doctor staff belonging to a given department
 * from doctorProfiles, EMR doctors, staffProfiles, and users.
 */
export function getDepartmentMembers(params: {
  departmentName: string;
  doctorProfiles?: DoctorProfile[];
  doctors?: Doctor[];
  staffProfiles?: { id: string; fullName: string; departmentName: string; roleTitle?: string; phone?: string; status?: string }[];
  users?: AppUser[];
  hospitalId?: string;
}): {
  doctors: DepartmentMemberSummary[];
  staff: DepartmentMemberSummary[];
  allMembers: DepartmentMemberSummary[];
} {
  const {
    departmentName,
    doctorProfiles = [],
    doctors = [],
    staffProfiles = [],
    users = [],
    hospitalId,
  } = params;

  const inHospital = (hId?: string) => {
    if (!hospitalId) return true;
    return hId ? hId === hospitalId : hospitalId === 'HOSP-001';
  };

  const doctorMap = new Map<string, DepartmentMemberSummary>();
  const staffMap = new Map<string, DepartmentMemberSummary>();

  const upsertDoctor = (doc: DepartmentMemberSummary) => {
    const key = doc.name.trim().toLowerCase();
    if (!key) return;
    const existing = doctorMap.get(key);
    if (!existing) {
      doctorMap.set(key, doc);
    } else {
      doctorMap.set(key, {
        ...existing,
        specialization: existing.specialization || doc.specialization,
        room: existing.room || doc.room,
        phone: existing.phone || doc.phone,
        status: existing.status || doc.status,
      });
    }
  };

  doctorProfiles.forEach((dp) => {
    if (!inHospital(dp.hospitalId)) return;
    if (!departmentsMatch(dp.department, departmentName)) return;
    upsertDoctor({
      id: dp.id || dp.doctorCode,
      name: dp.name,
      role: 'Doctor',
      department: dp.department,
      specialization: dp.specialization,
      room: dp.room,
      phone: dp.phone,
      status: dp.status || (dp.isAcceptingPatients ? 'Available' : 'Intake Closed'),
      isDoctor: true,
    });
  });

  doctors.forEach((d) => {
    if (!inHospital(d.hospitalId)) return;
    if (!departmentsMatch(d.department, departmentName)) return;
    upsertDoctor({
      id: d.id,
      name: d.name,
      role: 'Doctor',
      department: d.department,
      specialization: d.specialization,
      room: d.room,
      phone: d.phone,
      status: d.status || 'Available',
      isDoctor: true,
    });
  });

  users.forEach((u) => {
    if (!inHospital(u.hospitalId)) return;
    if (u.role === 'Super Admin') return;
    if (!departmentsMatch(u.department, departmentName)) return;

    if (u.role === 'Doctor') {
      upsertDoctor({
        id: u.id,
        name: u.name,
        role: 'Doctor',
        department: u.department,
        specialization: u.specialization,
        room: u.room,
        phone: u.phone,
        status: u.status === 'ACTIVE' ? 'Available' : u.status,
        isDoctor: true,
      });
    } else {
      const key = u.name.trim().toLowerCase();
      if (key && !staffMap.has(key)) {
        staffMap.set(key, {
          id: u.id,
          name: u.name,
          role: u.role,
          department: u.department,
          phone: u.phone,
          status: u.status,
          isDoctor: false,
        });
      }
    }
  });

  staffProfiles.forEach((sp) => {
    if (!departmentsMatch(sp.departmentName, departmentName)) return;
    const key = sp.fullName.trim().toLowerCase();
    if (key && !staffMap.has(key) && !doctorMap.has(key)) {
      staffMap.set(key, {
        id: sp.id,
        name: sp.fullName,
        role: sp.roleTitle || 'Staff',
        department: sp.departmentName,
        phone: sp.phone,
        status: sp.status,
        isDoctor: false,
      });
    }
  });

  const deptDoctors = Array.from(doctorMap.values());
  const deptStaff = Array.from(staffMap.values());
  return {
    doctors: deptDoctors,
    staff: deptStaff,
    allMembers: [...deptDoctors, ...deptStaff],
  };
}

export interface ComplaintRoutingResult {
  hasInput: boolean;
  hasClearMatch: boolean;
  matchedDepartmentNames: string[];
  primaryDepartment: string | null;
  matchedDoctors: Doctor[];
  matchReason: string | null;
}

/**
 * Matches Chief Complaints (selected chips and/or live typed text) against:
 * 1. Hospital department descriptions, names, codes, and HOD names
 * 2. Doctor specializations & departments
 * 3. SYMPTOMS_DATA and clinical keyword/synonym rules
 */
export function matchComplaintToDepartmentsAndDoctors(params: {
  complaints: string[];
  liveQuery?: string;
  departments: Department[];
  doctors: Doctor[];
}): ComplaintRoutingResult {
  const { complaints, liveQuery = '', departments, doctors } = params;

  const combinedParts = [...complaints.map((c) => c.trim()).filter(Boolean)];
  const trimmedLive = liveQuery.trim();
  if (trimmedLive && !combinedParts.some((c) => c.toLowerCase() === trimmedLive.toLowerCase())) {
    combinedParts.push(trimmedLive);
  }

  if (combinedParts.length === 0) {
    return {
      hasInput: false,
      hasClearMatch: false,
      matchedDepartmentNames: [],
      primaryDepartment: null,
      matchedDoctors: [],
      matchReason: null,
    };
  }

  const activeDepts = departments.filter((d) => d.isActive !== false);
  const inactiveCanonSet = new Set(
    departments
      .filter((d) => d.isActive === false)
      .map((d) => normalizeDepartmentName(d.name))
  );
  const deptPoolNames: string[] = [];
  const seenCanon = new Set<string>();

  const registerDeptName = (name?: string) => {
    const trimmed = (name || '').trim();
    if (!trimmed) return;
    const canon = normalizeDepartmentName(trimmed);
    if (!seenCanon.has(canon)) {
      seenCanon.add(canon);
      deptPoolNames.push(trimmed);
    }
  };

  // Prefer hospital's configured departments first so exact user-created casing ("Orthopaedics", "General medicine") wins
  activeDepts.forEach((d) => registerDeptName(d.name));
  doctors.forEach((d) => registerDeptName(d.department));

  const deptScores = new Map<string, { name: string; score: number; reasons: Set<string> }>();
  const ensureScoreEntry = (deptName: string) => {
    const canon = normalizeDepartmentName(deptName);
    const preferredName =
      deptPoolNames.find((n) => normalizeDepartmentName(n) === canon) || deptName;
    if (!deptScores.has(canon)) {
      deptScores.set(canon, { name: preferredName, score: 0, reasons: new Set() });
    }
    return deptScores.get(canon)!;
  };

  const fullText = combinedParts.join(' ');
  const queryTokens = tokenizeText(fullText);

  // 1. Match against configured Hospital Departments (name, code, description)
  activeDepts.forEach((dept) => {
    const entry = ensureScoreEntry(dept.name);
    const descScore = phraseOrTokenMatches(fullText, queryTokens, dept.description || '');
    if (descScore > 0) {
      entry.score += descScore * 2;
      entry.reasons.add(`department description (${dept.name})`);
    }
    const nameScore = phraseOrTokenMatches(
      fullText,
      queryTokens,
      `${dept.name} ${dept.code}`
    );
    if (nameScore > 0) {
      entry.score += nameScore * 1.5;
      entry.reasons.add(`department name (${dept.name})`);
    }
  });

  // 2. Match against SYMPTOMS_DATA (exact + partial, taking best match per department per complaint)
  for (const complaint of combinedParts) {
    const cLower = complaint.toLowerCase();
    const cTokens = tokenizeText(complaint);
    const bestSymScoreByDept = new Map<string, { score: number; reason: string }>();
    for (const sym of SYMPTOMS_DATA) {
      const sLower = sym.name.toLowerCase();
      let symScore = 0;
      let symReason = '';
      if (sLower === cLower) {
        symScore = 18;
        symReason = `symptom "${sym.name}"`;
      } else if (
        cLower.length >= 3 &&
        (sLower.includes(cLower) || cLower.includes(sLower))
      ) {
        symScore = 10;
        symReason = `symptom "${sym.name}"`;
      } else {
        const overlap = phraseOrTokenMatches(complaint, cTokens, sym.name);
        if (overlap >= 6) {
          symScore = overlap;
          symReason = `related symptom "${sym.name}"`;
        }
      }
      if (symScore > 0 && sym.suggestedDepartment) {
        const canon = normalizeDepartmentName(sym.suggestedDepartment);
        const prev = bestSymScoreByDept.get(canon);
        if (!prev || symScore > prev.score) {
          bestSymScoreByDept.set(canon, { score: symScore, reason: symReason });
        }
      }
    }
    bestSymScoreByDept.forEach((best, canon) => {
      const entry = ensureScoreEntry(canon);
      entry.score += best.score;
      entry.reasons.add(best.reason);
    });
  }

  // 3. Match against SPECIALTY_KEYWORDS (covers "arm pain", "leg pain", "cough", "burn", etc.)
  Object.entries(SPECIALTY_KEYWORDS).forEach(([canonSpecialty, keywords]) => {
    let bestKwScore = 0;
    let matchedKw = '';
    for (const kw of keywords) {
      if (fullText.toLowerCase().includes(kw)) {
        const kwWeight = kw.includes(' ') ? 14 : 8;
        if (kwWeight > bestKwScore) {
          bestKwScore = kwWeight;
          matchedKw = kw;
        }
      } else {
        for (const qt of queryTokens) {
          if (stemWord(qt) === stemWord(kw) || (qt.length >= 4 && kw.startsWith(qt))) {
            if (6 > bestKwScore) {
              bestKwScore = 6;
              matchedKw = kw;
            }
          }
        }
      }
    }

    if (bestKwScore > 0) {
      const entry = ensureScoreEntry(canonSpecialty);
      entry.score += bestKwScore;
      entry.reasons.add(`keyword "${matchedKw}"`);
    }
  });

  // 4. Match directly against Doctor specialization / department / name
  const directlyMatchedDoctors: Doctor[] = [];
  doctors.forEach((doc) => {
    const specScore = phraseOrTokenMatches(
      fullText,
      queryTokens,
      `${doc.specialization || ''} ${doc.department || ''}`
    );
    if (specScore > 0) {
      const entry = ensureScoreEntry(doc.department || 'General Medicine');
      entry.score += specScore;
      entry.reasons.add(`doctor specialty (${doc.specialization || doc.department})`);
      if (specScore >= 6) {
        directlyMatchedDoctors.push(doc);
      }
    }
  });

  // Prioritize departments actually configured in the hospital and/or staffed with doctors
  deptScores.forEach((entry, canon) => {
    if (entry.score <= 0) return;
    const isConfigured = activeDepts.some((d) => normalizeDepartmentName(d.name) === canon);
    const hasStaffedDoctor = doctors.some((doc) => normalizeDepartmentName(doc.department) === canon);
    if (isConfigured) entry.score += 20;
    if (hasStaffedDoctor) entry.score += 15;
  });

  const ranked = Array.from(deptScores.entries())
    .filter(([canon, item]) => item.score >= 6 && !inactiveCanonSet.has(canon))
    .map(([, item]) => item)
    .sort((a, b) => b.score - a.score);

  if (ranked.length === 0) {
    return {
      hasInput: true,
      hasClearMatch: false,
      matchedDepartmentNames: [],
      primaryDepartment: null,
      matchedDoctors: directlyMatchedDoctors,
      matchReason: null,
    };
  }

  const topScore = ranked[0].score;
  // Keep top department and any very close ties (e.g., within 80% of top score)
  const topMatches = ranked.filter((r) => r.score >= topScore * 0.85);
  const matchedDepartmentNames = topMatches.map((r) => r.name);

  // Prefer the highest-scoring department that actually exists in hospital departments or has doctors
  const preferredPrimary =
    topMatches.find((m) =>
      activeDepts.some((d) => departmentsMatch(d.name, m.name)) &&
      doctors.some((doc) => departmentsMatch(doc.department, m.name))
    ) ||
    topMatches.find((m) => activeDepts.some((d) => departmentsMatch(d.name, m.name))) ||
    topMatches[0];

  const primaryDepartment = preferredPrimary.name;
  const matchedDoctorsMap = new Map<string, Doctor>();

  doctors.forEach((doc) => {
    if (departmentsMatch(doc.department, primaryDepartment)) {
      matchedDoctorsMap.set(doc.id || doc.name, doc);
    }
  });

  // If primary department has no doctors yet, check other tied matched departments
  if (matchedDoctorsMap.size === 0) {
    for (const deptName of matchedDepartmentNames) {
      doctors.forEach((doc) => {
        if (departmentsMatch(doc.department, deptName)) {
          matchedDoctorsMap.set(doc.id || doc.name, doc);
        }
      });
    }
  }

  directlyMatchedDoctors.forEach((doc) => {
    if (departmentsMatch(doc.department, primaryDepartment)) {
      matchedDoctorsMap.set(doc.id || doc.name, doc);
    }
  });

  const topReasons = Array.from(preferredPrimary.reasons).slice(0, 2).join(' & ');

  return {
    hasInput: true,
    hasClearMatch: true,
    matchedDepartmentNames,
    primaryDepartment,
    matchedDoctors: Array.from(matchedDoctorsMap.values()),
    matchReason: topReasons ? `Matched ${topReasons}` : `Matched ${primaryDepartment}`,
  };
}
