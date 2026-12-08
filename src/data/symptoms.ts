export interface SymptomInfo {
  name: string;
  category: string;
  suggestedDepartment: string;
}

export const SYMPTOMS_DATA: SymptomInfo[] = [
  // General
  { name: 'Fever', category: 'General', suggestedDepartment: 'General Medicine' },
  { name: 'Fever with Cough', category: 'General', suggestedDepartment: 'General Medicine' },
  { name: 'Fever with Chills', category: 'General', suggestedDepartment: 'General Medicine' },
  { name: 'Fever with Headache', category: 'General', suggestedDepartment: 'General Medicine' },
  { name: 'Fever with Body Pain', category: 'General', suggestedDepartment: 'General Medicine' },
  { name: 'Fatigue', category: 'General', suggestedDepartment: 'General Medicine' },
  { name: 'Flu', category: 'General', suggestedDepartment: 'General Medicine' },
  { name: 'Weakness', category: 'General', suggestedDepartment: 'General Medicine' },
  { name: 'Body Pain', category: 'General', suggestedDepartment: 'General Medicine' },
  { name: 'Chills', category: 'General', suggestedDepartment: 'General Medicine' },
  { name: 'Dizziness', category: 'General', suggestedDepartment: 'General Medicine' },
  { name: 'Loss of Appetite', category: 'General', suggestedDepartment: 'General Medicine' },
  { name: 'Dehydration', category: 'General', suggestedDepartment: 'General Medicine' },
  { name: 'Weight Loss Unexplained', category: 'General', suggestedDepartment: 'General Medicine' },
  { name: 'General Checkup', category: 'General', suggestedDepartment: 'General Medicine' },

  // Respiratory
  { name: 'Cough', category: 'Respiratory', suggestedDepartment: 'Pulmonology' },
  { name: 'Dry Cough', category: 'Respiratory', suggestedDepartment: 'Pulmonology' },
  { name: 'Productive Cough with Phlegm', category: 'Respiratory', suggestedDepartment: 'Pulmonology' },
  { name: 'Cold', category: 'Respiratory', suggestedDepartment: 'General Medicine' },
  { name: 'Runny Nose', category: 'Respiratory', suggestedDepartment: 'ENT' },
  { name: 'Sore Throat', category: 'Respiratory', suggestedDepartment: 'ENT' },
  { name: 'Breathing Difficulty', category: 'Respiratory', suggestedDepartment: 'Pulmonology' },
  { name: 'Shortness of Breath', category: 'Respiratory', suggestedDepartment: 'Pulmonology' },
  { name: 'Chest Congestion', category: 'Respiratory', suggestedDepartment: 'Pulmonology' },
  { name: 'Wheezing', category: 'Respiratory', suggestedDepartment: 'Pulmonology' },

  // Digestive
  { name: 'Stomach Pain', category: 'Digestive', suggestedDepartment: 'Gastroenterology' },
  { name: 'Abdominal Pain', category: 'Digestive', suggestedDepartment: 'Gastroenterology' },
  { name: 'Acidity', category: 'Digestive', suggestedDepartment: 'Gastroenterology' },
  { name: 'Heartburn', category: 'Digestive', suggestedDepartment: 'Gastroenterology' },
  { name: 'Constipation', category: 'Digestive', suggestedDepartment: 'Gastroenterology' },
  { name: 'Diarrhea', category: 'Digestive', suggestedDepartment: 'Gastroenterology' },
  { name: 'Indigestion', category: 'Digestive', suggestedDepartment: 'Gastroenterology' },
  { name: 'Gas and Bloating', category: 'Digestive', suggestedDepartment: 'Gastroenterology' },
  { name: 'Nausea', category: 'Digestive', suggestedDepartment: 'General Medicine' },
  { name: 'Vomiting', category: 'Digestive', suggestedDepartment: 'General Medicine' },

  // Pain / Musculoskeletal
  { name: 'Back Pain', category: 'Pain', suggestedDepartment: 'Orthopedics' },
  { name: 'Lower Back Pain', category: 'Pain', suggestedDepartment: 'Orthopedics' },
  { name: 'Neck Pain', category: 'Pain', suggestedDepartment: 'Orthopedics' },
  { name: 'Shoulder Pain', category: 'Pain', suggestedDepartment: 'Orthopedics' },
  { name: 'Knee Pain', category: 'Pain', suggestedDepartment: 'Orthopedics' },
  { name: 'Joint Pain', category: 'Pain', suggestedDepartment: 'Orthopedics' },
  { name: 'Muscle Pain', category: 'Pain', suggestedDepartment: 'General Medicine' },
  { name: 'Foot Pain', category: 'Pain', suggestedDepartment: 'Orthopedics' },
  { name: 'Foot Swelling', category: 'Pain', suggestedDepartment: 'Orthopedics' },
  { name: 'Foot Injury', category: 'Pain', suggestedDepartment: 'Orthopedics' },
  { name: 'Fracture', category: 'Pain', suggestedDepartment: 'Orthopedics' },
  { name: 'Leg Pain', category: 'Pain', suggestedDepartment: 'Orthopedics' },
  { name: 'Chest Pain', category: 'Pain', suggestedDepartment: 'Cardiology' },

  // Skin
  { name: 'Skin Rash', category: 'Skin', suggestedDepartment: 'Dermatology' },
  { name: 'Itching', category: 'Skin', suggestedDepartment: 'Dermatology' },
  { name: 'Fungal Infection', category: 'Skin', suggestedDepartment: 'Dermatology' },
  { name: 'Skin Allergy', category: 'Skin', suggestedDepartment: 'Dermatology' },
  { name: 'Swelling', category: 'Skin', suggestedDepartment: 'General Medicine' },
  { name: 'Wound', category: 'Skin', suggestedDepartment: 'General Surgery' },
  { name: 'Burn', category: 'Skin', suggestedDepartment: 'Dermatology' },
  { name: 'Acne', category: 'Skin', suggestedDepartment: 'Dermatology' },

  // Neurological
  { name: 'Headache', category: 'Neurological', suggestedDepartment: 'General Medicine' },
  { name: 'Migraine', category: 'Neurological', suggestedDepartment: 'Neurology' },
  { name: 'Numbness', category: 'Neurological', suggestedDepartment: 'Neurology' },
  { name: 'Tingling Sensation', category: 'Neurological', suggestedDepartment: 'Neurology' },
  { name: 'Tremors', category: 'Neurological', suggestedDepartment: 'Neurology' },
  { name: 'Seizures', category: 'Neurological', suggestedDepartment: 'Neurology' },

  // Eye
  { name: 'Eye Pain', category: 'Eye', suggestedDepartment: 'Ophthalmology' },
  { name: 'Red Eye', category: 'Eye', suggestedDepartment: 'Ophthalmology' },
  { name: 'Blurred Vision', category: 'Eye', suggestedDepartment: 'Ophthalmology' },
  { name: 'Eye Irritation', category: 'Eye', suggestedDepartment: 'Ophthalmology' },
  { name: 'Watery Eyes', category: 'Eye', suggestedDepartment: 'Ophthalmology' },

  // ENT
  { name: 'Ear Pain', category: 'ENT', suggestedDepartment: 'ENT' },
  { name: 'Hearing Problem', category: 'ENT', suggestedDepartment: 'ENT' },
  { name: 'Nasal Blockage', category: 'ENT', suggestedDepartment: 'ENT' },
  { name: 'Sinus Problem', category: 'ENT', suggestedDepartment: 'ENT' },
  { name: 'Tinnitus (Ear Ringing)', category: 'ENT', suggestedDepartment: 'ENT' },

  // Urinary
  { name: 'Frequent Urination', category: 'Urinary', suggestedDepartment: 'Urology' },
  { name: 'Burning Urination', category: 'Urinary', suggestedDepartment: 'Urology' },
  { name: 'Blood in Urine', category: 'Urinary', suggestedDepartment: 'Urology' },
  { name: 'Urinary Pain', category: 'Urinary', suggestedDepartment: 'Urology' },

  // Women's Health
  { name: 'Menstrual Pain', category: "Women's Health", suggestedDepartment: 'Gynecology' },
  { name: 'Irregular Periods', category: "Women's Health", suggestedDepartment: 'Gynecology' },
  { name: 'Heavy Menstrual Bleeding', category: "Women's Health", suggestedDepartment: 'Gynecology' },
  { name: 'Pregnancy-related Complaint', category: "Women's Health", suggestedDepartment: 'Gynecology' },

  // Dental
  { name: 'Tooth Pain', category: 'Dental', suggestedDepartment: 'Dental' },
  { name: 'Bleeding Gums', category: 'Dental', suggestedDepartment: 'Dental' },
  { name: 'Jaw Swelling', category: 'Dental', suggestedDepartment: 'Dental' },

  // Pediatrics
  { name: 'Infant Colic', category: 'Pediatrics', suggestedDepartment: 'Pediatrics' },
  { name: 'Childhood Vaccination', category: 'Pediatrics', suggestedDepartment: 'Pediatrics' },
  { name: 'Pediatric Fever', category: 'Pediatrics', suggestedDepartment: 'Pediatrics' },
];

export const SYMPTOM_NAMES = SYMPTOMS_DATA.map((s) => s.name);

export function getRecommendedDepartment(symptoms: string[]): string {
  if (!symptoms || symptoms.length === 0) return 'General Medicine';
  for (const symptom of symptoms) {
    const match = SYMPTOMS_DATA.find((s) => s.name.toLowerCase() === symptom.toLowerCase());
    if (match && match.suggestedDepartment) {
      return match.suggestedDepartment;
    }
  }
  return 'General Medicine';
}
