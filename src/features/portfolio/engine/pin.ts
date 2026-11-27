export const DEFAULT_MASTER_PIN = '0000';
export const NO_LOCK_PROFILE_PIN = '0000';

export function isValidFourDigitPin(pin: string): boolean {
  return /^\d{4}$/.test(pin.trim());
}

export function shouldPromptPinForProfile(profilePin: string | undefined | null): boolean {
  const clean = String(profilePin ?? '').trim();
  return clean !== '' && clean !== NO_LOCK_PROFILE_PIN;
}

export function shouldPromptMasterPin(masterPin: string | undefined | null): boolean {
  const clean = String(masterPin ?? '').trim();
  return clean !== '' && clean !== DEFAULT_MASTER_PIN;
}

export function verifyMasterPin(inputPin: string, masterPin: string): boolean {
  const clean = inputPin.trim();
  if (!isValidFourDigitPin(clean)) return false;
  return clean === masterPin.trim();
}

export function verifyProfileAccessPin(
  inputPin: string,
  profilePin: string,
  masterPin: string
): 'profile_pin' | 'master_pin' | null {
  const clean = inputPin.trim();
  if (!isValidFourDigitPin(clean)) return null;
  if (clean === profilePin.trim()) return 'profile_pin';
  if (clean === masterPin.trim()) return 'master_pin';
  return null;
}
