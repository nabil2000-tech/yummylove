// Lebanese phone validation: exactly 8 digits after cleaning
export function cleanPhone(input: string): string {
  return (input || "").replace(/\D/g, "").slice(0, 8);
}

export function isValidLebanesePhone(input: string): boolean {
  const cleaned = cleanPhone(input);
  return /^\d{8}$/.test(cleaned);
}

export const PHONE_ERROR = "Please enter a valid Lebanese phone number (8 digits).";
