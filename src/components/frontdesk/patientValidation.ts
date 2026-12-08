export function validatePatientAddress(address: string): string | null {
  const trimmed = (address || '').trim();
  if (!trimmed) {
    return "Please enter the patient's complete address.";
  }
  if (trimmed.length < 4) {
    return 'Please enter a more complete address (at least 4 characters).';
  }
  if (trimmed.length > 500) {
    return 'Address cannot exceed 500 characters.';
  }
  return null;
}

export function validateEmergencyPhone(phone: string): string | null {
  const trimmed = (phone || '').trim();
  if (!trimmed) {
    return 'Please enter an emergency contact phone number.';
  }
  if (!/^[+\d\s\-().]+$/.test(trimmed)) {
    return 'Emergency contact number may only contain digits, +, spaces, hyphens, or parentheses.';
  }
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length < 7 || digits.length > 15) {
    return 'Please enter a valid emergency contact phone number (7 to 15 digits).';
  }
  return null;
}

export function validatePrimaryPhone(phone: string): string | null {
  const trimmed = (phone || '').trim();
  if (!trimmed) {
    return 'Please enter a valid contact phone number.';
  }
  if (!/^[+\d\s\-().]+$/.test(trimmed)) {
    return 'Contact phone number may only contain digits, +, spaces, hyphens, or parentheses.';
  }
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length < 7 || digits.length > 15) {
    return 'Please enter a valid contact phone number (7 to 15 digits).';
  }
  return null;
}
