export interface DiagnosisItem {
  code: string;
  name: string;
  category: string;
  display: string;
}

export const DIAGNOSES_DATA: DiagnosisItem[] = [
  // General & Infectious
  { code: 'R50.9', name: 'Fever, unspecified (Pyrexia)', category: 'General', display: 'Fever — R50.9' },
  { code: 'R50.81', name: 'Fever with Chills', category: 'General', display: 'Fever with Chills — R50.81' },
  { code: 'R50.9/R05', name: 'Fever with Cough', category: 'General', display: 'Fever with Cough — R50.9/R05' },
  { code: 'R50.9/R51', name: 'Fever with Headache', category: 'General', display: 'Fever with Headache — R50.9/R51' },
  { code: 'R53.83', name: 'Fatigue and malaise', category: 'General', display: 'Fatigue — R53.83' },
  { code: 'J09.X2', name: 'Influenza (Flu)', category: 'Infectious', display: 'Flu / Influenza — J09.X2' },
  { code: 'A90', name: 'Dengue fever [classical dengue]', category: 'Infectious', display: 'Dengue Fever — A90' },
  { code: 'B34.9', name: 'Viral infection, unspecified', category: 'Infectious', display: 'Viral Infection — B34.9' },
  { code: 'A01.0', name: 'Typhoid fever', category: 'Infectious', display: 'Typhoid Fever — A01.0' },
  { code: 'B54', name: 'Unspecified malaria', category: 'Infectious', display: 'Malaria — B54' },

  // Respiratory
  { code: 'J00', name: 'Acute nasopharyngitis [common cold]', category: 'Respiratory', display: 'Common Cold / Nasopharyngitis — J00' },
  { code: 'J02.9', name: 'Acute pharyngitis, unspecified', category: 'Respiratory', display: 'Acute Pharyngitis (Sore Throat) — J02.9' },
  { code: 'J03.90', name: 'Acute tonsillitis, unspecified', category: 'Respiratory', display: 'Acute Tonsillitis — J03.90' },
  { code: 'J01.90', name: 'Acute sinusitis, unspecified', category: 'Respiratory', display: 'Acute Sinusitis — J01.90' },
  { code: 'J20.9', name: 'Acute bronchitis, unspecified', category: 'Respiratory', display: 'Acute Bronchitis — J20.9' },
  { code: 'R05', name: 'Cough, unspecified', category: 'Respiratory', display: 'Cough — R05' },
  { code: 'J45.909', name: 'Unspecified asthma, uncomplicated', category: 'Respiratory', display: 'Bronchial Asthma — J45.909' },
  { code: 'J44.9', name: 'Chronic obstructive pulmonary disease (COPD)', category: 'Respiratory', display: 'COPD — J44.9' },
  { code: 'J18.9', name: 'Pneumonia, unspecified organism', category: 'Respiratory', display: 'Pneumonia — J18.9' },

  // Gastrointestinal
  { code: 'A09', name: 'Infectious gastroenteritis and colitis', category: 'Gastrointestinal', display: 'Acute Gastroenteritis (Food Poisoning) — A09' },
  { code: 'K21.9', name: 'Gastro-esophageal reflux disease without esophagitis', category: 'Gastrointestinal', display: 'GERD / Acidity — K21.9' },
  { code: 'K29.70', name: 'Gastritis, unspecified', category: 'Gastrointestinal', display: 'Acute Gastritis — K29.70' },
  { code: 'K59.00', name: 'Constipation, unspecified', category: 'Gastrointestinal', display: 'Constipation — K59.00' },
  { code: 'R10.9', name: 'Unspecified abdominal pain', category: 'Gastrointestinal', display: 'Abdominal Pain — R10.9' },
  { code: 'K58.9', name: 'Irritable bowel syndrome without diarrhea', category: 'Gastrointestinal', display: 'Irritable Bowel Syndrome — K58.9' },

  // Musculoskeletal & Injuries
  { code: 'M54.5', name: 'Low back pain', category: 'Musculoskeletal', display: 'Low Back Pain / Lumbago — M54.5' },
  { code: 'M54.2', name: 'Cervicalgia (Neck pain)', category: 'Musculoskeletal', display: 'Neck Pain / Cervical Spondylosis — M54.2' },
  { code: 'M17.9', name: 'Osteoarthritis of knee, unspecified', category: 'Musculoskeletal', display: 'Knee Osteoarthritis — M17.9' },
  { code: 'M25.50', name: 'Pain in unspecified joint', category: 'Musculoskeletal', display: 'Joint Pain (Arthralgia) — M25.50' },
  { code: 'S82.90XA', name: 'Fracture of unspecified lower leg', category: 'Musculoskeletal', display: 'Fracture of Lower Limb — S82.90XA' },
  { code: 'M79.1', name: 'Myalgia (Muscle pain)', category: 'Musculoskeletal', display: 'Muscle Pain / Myalgia — M79.1' },
  { code: 'M79.671', name: 'Pain in right foot', category: 'Musculoskeletal', display: 'Foot Pain — M79.671' },

  // Cardiovascular & Metabolic
  { code: 'I10', name: 'Essential (primary) hypertension', category: 'Cardiovascular', display: 'Hypertension — I10' },
  { code: 'E11.9', name: 'Type 2 diabetes mellitus without complications', category: 'Metabolic', display: 'Type 2 Diabetes Mellitus — E11.9' },
  { code: 'E78.5', name: 'Hyperlipidemia, unspecified', category: 'Metabolic', display: 'Dyslipidemia / High Cholesterol — E78.5' },
  { code: 'I20.9', name: 'Angina pectoris, unspecified', category: 'Cardiovascular', display: 'Angina Pectoris (Chest Pain) — I20.9' },

  // Neurological
  { code: 'R51.9', name: 'Headache, unspecified', category: 'Neurological', display: 'Headache — R51.9' },
  { code: 'G43.909', name: 'Migraine, unspecified, not intractable', category: 'Neurological', display: 'Migraine — G43.909' },
  { code: 'G44.209', name: 'Tension-type headache, unspecified', category: 'Neurological', display: 'Tension Headache — G44.209' },
  { code: 'R42', name: 'Dizziness and giddiness (Vertigo)', category: 'Neurological', display: 'Vertigo / Dizziness — R42' },

  // Skin & Allergy
  { code: 'L23.9', name: 'Allergic contact dermatitis, unspecified cause', category: 'Dermatology', display: 'Allergic Contact Dermatitis — L23.9' },
  { code: 'B35.9', name: 'Dermatophytosis (Fungal skin infection)', category: 'Dermatology', display: 'Fungal Infection (Tinea) — B35.9' },
  { code: 'L50.9', name: 'Urticaria, unspecified (Hives)', category: 'Dermatology', display: 'Urticaria / Skin Allergy — L50.9' },
  { code: 'L70.0', name: 'Acne vulgaris', category: 'Dermatology', display: 'Acne Vulgaris — L70.0' },

  // Eye & ENT
  { code: 'H10.9', name: 'Unspecified conjunctivitis', category: 'Ophthalmology', display: 'Conjunctivitis (Red Eye) — H10.9' },
  { code: 'H66.90', name: 'Otitis media, unspecified', category: 'ENT', display: 'Otitis Media (Ear Infection) — H66.90' },
  { code: 'H93.19', name: 'Tinnitus, unspecified ear', category: 'ENT', display: 'Tinnitus — H93.19' },

  // Urinary
  { code: 'N39.0', name: 'Urinary tract infection, site not specified', category: 'Urology', display: 'Urinary Tract Infection (UTI) — N39.0' },
  { code: 'N20.0', name: 'Calculus of kidney (Kidney stone)', category: 'Urology', display: 'Renal Calculus / Kidney Stone — N20.0' },
];

export const DIAGNOSIS_NAMES = DIAGNOSES_DATA.map((d) => d.name);
