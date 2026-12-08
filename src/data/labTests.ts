import { LabTestResultField } from '../types/emr';

export interface LabTestCatalogItem {
  id: string;
  name: string;
  category: 'Blood Tests' | 'Urine Tests' | 'Imaging' | 'Cardiac' | 'Hormonal' | 'Microbiology';
  description: string;
  sampleRequired: string;
  turnaroundTime: string;
  defaultParameters: LabTestResultField[];
}

export const LAB_TESTS_CATALOG: LabTestCatalogItem[] = [
  {
    id: 'LAB-CBC',
    name: 'Complete Blood Count (CBC)',
    category: 'Blood Tests',
    description: 'Measures RBC, WBC, Hemoglobin, Hematocrit, and Platelets',
    sampleRequired: 'Whole Blood (EDTA)',
    turnaroundTime: '2 hours',
    defaultParameters: [
      { name: 'Hemoglobin', value: '13.8', unit: 'g/dL', refRange: '13.0 - 17.0', status: 'Normal' },
      { name: 'Total WBC Count', value: '7,400', unit: '/µL', refRange: '4,000 - 11,000', status: 'Normal' },
      { name: 'Platelet Count', value: '240,000', unit: '/µL', refRange: '150,000 - 450,000', status: 'Normal' },
      { name: 'RBC Count', value: '4.8', unit: 'mil/µL', refRange: '4.5 - 5.9', status: 'Normal' },
      { name: 'Hematocrit (PCV)', value: '42.0', unit: '%', refRange: '40 - 50', status: 'Normal' },
    ],
  },
  {
    id: 'LAB-FBS',
    name: 'Fasting Blood Sugar (FBS)',
    category: 'Blood Tests',
    description: 'Evaluates glucose level after 8-10 hours overnight fasting',
    sampleRequired: 'Fluoride Plasma',
    turnaroundTime: '1 hour',
    defaultParameters: [
      { name: 'Fasting Glucose', value: '94', unit: 'mg/dL', refRange: '70 - 99', status: 'Normal' },
    ],
  },
  {
    id: 'LAB-PPBS',
    name: 'Post Prandial Blood Sugar (PPBS)',
    category: 'Blood Tests',
    description: 'Evaluates glucose level 2 hours after a meal',
    sampleRequired: 'Fluoride Plasma',
    turnaroundTime: '1 hour',
    defaultParameters: [
      { name: 'PP Blood Glucose', value: '132', unit: 'mg/dL', refRange: '< 140', status: 'Normal' },
    ],
  },
  {
    id: 'LAB-HBA1C',
    name: 'Glycated Hemoglobin (HbA1c)',
    category: 'Blood Tests',
    description: '3-month average blood glucose control',
    sampleRequired: 'Whole Blood (EDTA)',
    turnaroundTime: '2 hours',
    defaultParameters: [
      { name: 'HbA1c', value: '5.6', unit: '%', refRange: '< 5.7 (Normal), 5.7-6.4 (Prediabetes)', status: 'Normal' },
      { name: 'Estimated Avg Glucose (eAG)', value: '114', unit: 'mg/dL', refRange: '90 - 120', status: 'Normal' },
    ],
  },
  {
    id: 'LAB-CRP',
    name: 'C-Reactive Protein (CRP) Quantitative',
    category: 'Blood Tests',
    description: 'High sensitivity marker of acute inflammation or infection',
    sampleRequired: 'Serum',
    turnaroundTime: '2 hours',
    defaultParameters: [
      { name: 'CRP Quantitative', value: '3.2', unit: 'mg/L', refRange: '< 5.0', status: 'Normal' },
    ],
  },
  {
    id: 'LAB-ESR',
    name: 'Erythrocyte Sedimentation Rate (ESR)',
    category: 'Blood Tests',
    description: 'Non-specific marker for systemic inflammation',
    sampleRequired: 'Sodium Citrate Blood',
    turnaroundTime: '1 hour',
    defaultParameters: [
      { name: 'ESR (1st Hour)', value: '12', unit: 'mm/hr', refRange: '0 - 15', status: 'Normal' },
    ],
  },
  {
    id: 'LAB-KFT',
    name: 'Kidney Function Test (KFT / RFT)',
    category: 'Blood Tests',
    description: 'Evaluates renal health including Urea and Creatinine',
    sampleRequired: 'Serum',
    turnaroundTime: '2 hours',
    defaultParameters: [
      { name: 'Serum Creatinine', value: '0.9', unit: 'mg/dL', refRange: '0.6 - 1.2', status: 'Normal' },
      { name: 'Blood Urea Nitrogen (BUN)', value: '14', unit: 'mg/dL', refRange: '7 - 20', status: 'Normal' },
      { name: 'Serum Uric Acid', value: '5.1', unit: 'mg/dL', refRange: '3.5 - 7.2', status: 'Normal' },
      { name: 'eGFR', value: '98', unit: 'mL/min/1.73m²', refRange: '> 90', status: 'Normal' },
    ],
  },
  {
    id: 'LAB-LFT',
    name: 'Liver Function Test (LFT)',
    category: 'Blood Tests',
    description: 'Evaluates liver enzymes, Bilirubin, and Albumin',
    sampleRequired: 'Serum',
    turnaroundTime: '3 hours',
    defaultParameters: [
      { name: 'Total Bilirubin', value: '0.8', unit: 'mg/dL', refRange: '0.2 - 1.2', status: 'Normal' },
      { name: 'SGOT / AST', value: '26', unit: 'U/L', refRange: '10 - 40', status: 'Normal' },
      { name: 'SGPT / ALT', value: '31', unit: 'U/L', refRange: '10 - 45', status: 'Normal' },
      { name: 'Alkaline Phosphatase (ALP)', value: '88', unit: 'U/L', refRange: '40 - 130', status: 'Normal' },
      { name: 'Total Protein', value: '7.2', unit: 'g/dL', refRange: '6.4 - 8.3', status: 'Normal' },
      { name: 'Serum Albumin', value: '4.4', unit: 'g/dL', refRange: '3.5 - 5.0', status: 'Normal' },
    ],
  },
  {
    id: 'LAB-LIPID',
    name: 'Lipid Profile (Complete)',
    category: 'Blood Tests',
    description: 'Total Cholesterol, HDL, LDL, Triglycerides',
    sampleRequired: 'Serum (Fasting 12h)',
    turnaroundTime: '3 hours',
    defaultParameters: [
      { name: 'Total Cholesterol', value: '184', unit: 'mg/dL', refRange: '< 200', status: 'Normal' },
      { name: 'HDL Cholesterol (Good)', value: '48', unit: 'mg/dL', refRange: '> 40', status: 'Normal' },
      { name: 'LDL Cholesterol (Bad)', value: '108', unit: 'mg/dL', refRange: '< 100 (Desirable)', status: 'Normal' },
      { name: 'Triglycerides', value: '142', unit: 'mg/dL', refRange: '< 150', status: 'Normal' },
    ],
  },
  {
    id: 'LAB-TSH',
    name: 'Thyroid Stimulating Hormone (TSH)',
    category: 'Hormonal',
    description: 'Primary screening test for thyroid dysfunction',
    sampleRequired: 'Serum',
    turnaroundTime: '3 hours',
    defaultParameters: [
      { name: 'TSH Ultrasensitive', value: '2.45', unit: 'µIU/mL', refRange: '0.45 - 4.50', status: 'Normal' },
    ],
  },
  {
    id: 'LAB-URINE',
    name: 'Urine Routine & Microscopic Examination',
    category: 'Urine Tests',
    description: 'Physical, chemical, and microscopic analysis of urine',
    sampleRequired: 'Clean Catch Midstream Urine',
    turnaroundTime: '1 hour',
    defaultParameters: [
      { name: 'Urine Color', value: 'Pale Yellow', unit: '', refRange: 'Pale Yellow to Amber', status: 'Normal' },
      { name: 'pH', value: '6.0', unit: '', refRange: '4.5 - 8.0', status: 'Normal' },
      { name: 'Specific Gravity', value: '1.018', unit: '', refRange: '1.005 - 1.030', status: 'Normal' },
      { name: 'Protein / Albumin', value: 'Nil', unit: '', refRange: 'Nil', status: 'Normal' },
      { name: 'Sugar / Glucose', value: 'Nil', unit: '', refRange: 'Nil', status: 'Normal' },
      { name: 'Pus Cells (WBC)', value: '2 - 3', unit: '/HPF', refRange: '0 - 5', status: 'Normal' },
      { name: 'RBCs', value: 'Nil', unit: '/HPF', refRange: 'Nil / occasional', status: 'Normal' },
    ],
  },
  {
    id: 'LAB-DENGUE',
    name: 'Dengue NS1 Antigen & IgM/IgG Duo',
    category: 'Blood Tests',
    description: 'Early detection of acute dengue viral infection',
    sampleRequired: 'Serum',
    turnaroundTime: '1 hour',
    defaultParameters: [
      { name: 'Dengue NS1 Antigen', value: 'Negative', unit: '', refRange: 'Negative', status: 'Normal' },
      { name: 'Dengue IgM Antibodies', value: 'Negative', unit: '', refRange: 'Negative', status: 'Normal' },
      { name: 'Dengue IgG Antibodies', value: 'Negative', unit: '', refRange: 'Negative', status: 'Normal' },
    ],
  },
  {
    id: 'LAB-WIDAL',
    name: 'Widal Slide Agglutination Test (Typhoid)',
    category: 'Blood Tests',
    description: 'Detects antibodies against Salmonella enterica serotypes',
    sampleRequired: 'Serum',
    turnaroundTime: '2 hours',
    defaultParameters: [
      { name: 'S. Typhi (O)', value: '< 1:80', unit: 'Titer', refRange: '< 1:80 (Negative)', status: 'Normal' },
      { name: 'S. Typhi (H)', value: '< 1:80', unit: 'Titer', refRange: '< 1:80 (Negative)', status: 'Normal' },
    ],
  },
  {
    id: 'LAB-XRAY-CHEST',
    name: 'Chest X-Ray (PA View)',
    category: 'Imaging',
    description: 'Radiographic examination of the chest, lungs, and heart',
    sampleRequired: 'Radiology Imaging',
    turnaroundTime: '1 hour',
    defaultParameters: [
      { name: 'Lung Fields', value: 'Clear, no focal consolidation or effusion', unit: '', refRange: 'Clear lung fields', status: 'Normal' },
      { name: 'Cardiothoracic Ratio', value: 'Within normal limits (< 0.5)', unit: '', refRange: '< 0.5', status: 'Normal' },
      { name: 'Costophrenic Angles', value: 'Sharp and clear bilaterally', unit: '', refRange: 'Sharp bilaterally', status: 'Normal' },
    ],
  },
  {
    id: 'LAB-ECG',
    name: '12-Lead Electrocardiogram (ECG)',
    category: 'Cardiac',
    description: 'Records electrical activity of the heart',
    sampleRequired: 'Cardiology Diagnostics',
    turnaroundTime: '30 mins',
    defaultParameters: [
      { name: 'Rhythm', value: 'Normal Sinus Rhythm', unit: '', refRange: 'Normal Sinus', status: 'Normal' },
      { name: 'Heart Rate', value: '74', unit: 'bpm', refRange: '60 - 100', status: 'Normal' },
      { name: 'PR Interval', value: '154', unit: 'ms', refRange: '120 - 200', status: 'Normal' },
      { name: 'QRS Duration', value: '88', unit: 'ms', refRange: '< 120', status: 'Normal' },
      { name: 'ST-T Wave', value: 'No acute ST elevation or T inversion', unit: '', refRange: 'Normal', status: 'Normal' },
    ],
  },
  {
    id: 'LAB-USG-ABDOMEN',
    name: 'Ultrasound Abdomen & Pelvis (USG)',
    category: 'Imaging',
    description: 'High frequency sound waves imaging of abdominal organs',
    sampleRequired: 'Ultrasound (Full Bladder)',
    turnaroundTime: '2 hours',
    defaultParameters: [
      { name: 'Liver', value: 'Normal size and echo texture, no focal lesion', unit: '', refRange: 'Normal', status: 'Normal' },
      { name: 'Gallbladder', value: 'Well distended, no calculi or wall thickening', unit: '', refRange: 'Normal', status: 'Normal' },
      { name: 'Kidneys', value: 'Both kidneys normal size and position', unit: '', refRange: 'Normal', status: 'Normal' },
    ],
  },
  {
    id: 'LAB-SERUM-ELEC',
    name: 'Serum Electrolytes (Na+, K+, Cl-)',
    category: 'Blood Tests',
    description: 'Sodium, Potassium, Chloride evaluation',
    sampleRequired: 'Serum',
    turnaroundTime: '1 hour',
    defaultParameters: [
      { name: 'Sodium (Na+)', value: '139', unit: 'mEq/L', refRange: '136 - 145', status: 'Normal' },
      { name: 'Potassium (K+)', value: '4.2', unit: 'mEq/L', refRange: '3.5 - 5.1', status: 'Normal' },
      { name: 'Chloride (Cl-)', value: '101', unit: 'mEq/L', refRange: '98 - 107', status: 'Normal' },
    ],
  },
];

export const LAB_TEST_NAMES = LAB_TESTS_CATALOG.map((t) => t.name);
