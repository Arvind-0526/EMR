import type { Department } from '../types/admin';
import { departmentsMatch, normalizeDepartmentName } from '../utils/departmentRouting';

export interface DefaultDepartmentTemplate {
  code: string;
  name: string;
  description: string;
  isActive: boolean;
}

export const DEFAULT_HOSPITAL_DEPARTMENTS: DefaultDepartmentTemplate[] = [
  {
    code: 'GEN-MED',
    name: 'General Medicine',
    description:
      'Primary adult care for fevers, infections, cold and flu symptoms, cough, body pain, headaches, unexplained fatigue, weakness, dehydration, hypertension, diabetes, and general health checkups.',
    isActive: true,
  },
  {
    code: 'ORTHO',
    name: 'Orthopaedics',
    description:
      'Diagnosis and treatment of bone, joint, muscle, and spine conditions including leg pain, arm pain, knee pain, back and neck pain, shoulder pain, foot pain, fractures, sprains, arthritis, and trauma injuries.',
    isActive: true,
  },
  {
    code: 'PED',
    name: 'Pediatrics',
    description:
      'Medical care for infants, children, and adolescents covering pediatric fever, infant colic, childhood infections, growth and developmental checks, and routine childhood vaccinations.',
    isActive: true,
  },
  {
    code: 'CARD',
    name: 'Cardiology',
    description:
      'Heart and vascular care for chest pain, chest tightness, palpitations, shortness of breath, hypertension, angina, arrhythmia, and cardiovascular risk evaluation.',
    isActive: true,
  },
  {
    code: 'DERM',
    name: 'Dermatology',
    description:
      'Skin, hair, and nail care covering skin rashes, itching, fungal infections, skin allergies, acne, eczema, psoriasis, dermatitis, and minor skin burns.',
    isActive: true,
  },
  {
    code: 'ENT',
    name: 'ENT',
    description:
      'Ear, nose, and throat care for ear pain, sore throat, runny nose, nasal blockage, sinus problems, tonsillitis, hearing loss, tinnitus (ear ringing), and vertigo.',
    isActive: true,
  },
  {
    code: 'GYN',
    name: 'Gynecology',
    description:
      "Women's reproductive health, menstrual pain, irregular periods, heavy menstrual bleeding, pelvic pain, PCOS, prenatal care, and pregnancy-related consultations.",
    isActive: true,
  },
  {
    code: 'PULM',
    name: 'Pulmonology',
    description:
      'Respiratory and lung care for persistent cough, dry or productive cough with phlegm, breathing difficulty, shortness of breath, chest congestion, wheezing, asthma, and bronchitis.',
    isActive: true,
  },
  {
    code: 'OPHTH',
    name: 'Ophthalmology',
    description:
      'Comprehensive eye and vision care for eye pain, red eye, blurred vision, eye irritation, watery eyes, conjunctivitis, and cataract screening.',
    isActive: true,
  },
  {
    code: 'GASTRO',
    name: 'Gastroenterology',
    description:
      'Digestive and gastrointestinal care for stomach pain, abdominal pain, acidity, heartburn, indigestion, gas and bloating, constipation, diarrhea, nausea, and liver disorders.',
    isActive: true,
  },
  {
    code: 'NEURO',
    name: 'Neurology',
    description:
      'Brain, nerve, and nervous system care for migraines, severe headaches, numbness, tingling sensations, tremors, seizures, nerve pain, and stroke follow-up.',
    isActive: true,
  },
  {
    code: 'URO',
    name: 'Urology',
    description:
      'Urinary tract and kidney care for frequent urination, burning urination, blood in urine, urinary pain, kidney stones, and bladder or prostate conditions.',
    isActive: true,
  },
  {
    code: 'DENT',
    name: 'Dental',
    description:
      'Oral and dental care for tooth pain, cavities, bleeding gums, jaw swelling, dental infections, root canal evaluation, and routine oral checkups.',
    isActive: true,
  },
  {
    code: 'PLAST-SURG',
    name: 'Plastic Surgery',
    description:
      'Reconstructive and cosmetic surgical care for burns, scars, keloids, skin grafts, lacerations, hand surgery, facial trauma, and congenital deformities.',
    isActive: true,
  },
  {
    code: 'GEN-SURG',
    name: 'General Surgery',
    description:
      'Surgical evaluation and procedures for acute wounds, abscesses, hernias, appendicitis, gallbladder disease, lumps, and minor surgical care.',
    isActive: true,
  },
];

/**
 * Builds the full default Hospital Departments list for a newly provisioned hospital.
 */
export function buildDefaultDepartmentsForHospital(hospitalId: string): Department[] {
  const today = new Date().toISOString().slice(0, 10);
  return DEFAULT_HOSPITAL_DEPARTMENTS.map((tpl) => ({
    id: `dept-${hospitalId}-${tpl.code}`,
    code: tpl.code,
    name: tpl.name,
    description: tpl.description,
    headDoctorName: undefined,
    isActive: tpl.isActive,
    hospitalId,
    createdAt: today,
    updatedAt: today,
  }));
}

/**
 * Non-destructively adds any missing default departments for a hospital,
 * preserving all existing departments, edits, custom descriptions, and active/inactive statuses.
 */
export function mergeMissingDefaultDepartments(
  allDepartments: Department[],
  hospitalId: string
): { merged: Department[]; added: Department[] } {
  const hospitalDepts = allDepartments.filter((d) =>
    d.hospitalId ? d.hospitalId === hospitalId : hospitalId === 'HOSP-001'
  );

  const usedCodes = new Set(
    hospitalDepts.map((d) => (d.code || '').trim().toUpperCase()).filter(Boolean)
  );
  const existingCanonNames = new Set(
    hospitalDepts.map((d) => normalizeDepartmentName(d.name)).filter(Boolean)
  );

  const today = new Date().toISOString().slice(0, 10);
  const added: Department[] = [];

  for (const tpl of DEFAULT_HOSPITAL_DEPARTMENTS) {
    const canon = normalizeDepartmentName(tpl.name);
    const alreadyExists =
      existingCanonNames.has(canon) ||
      hospitalDepts.some((d) => departmentsMatch(d.name, tpl.name));
    if (alreadyExists) continue;

    let code = tpl.code;
    if (usedCodes.has(code)) {
      let suffix = 2;
      while (usedCodes.has(`${tpl.code}-${suffix}`)) suffix += 1;
      code = `${tpl.code}-${suffix}`;
    }
    usedCodes.add(code);
    existingCanonNames.add(canon);

    added.push({
      id: `dept-${hospitalId}-${code}`,
      code,
      name: tpl.name,
      description: tpl.description,
      headDoctorName: undefined,
      isActive: tpl.isActive,
      hospitalId,
      createdAt: today,
      updatedAt: today,
    });
  }

  if (added.length === 0) {
    return { merged: allDepartments, added: [] };
  }

  return {
    merged: [...allDepartments, ...added],
    added,
  };
}
