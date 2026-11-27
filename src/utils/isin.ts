/**
 * ISO 6166 ISIN normalization, check-digit calculation, and validation.
 */

export function normalizeIsin(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, '');
}

function isinToDigits(code: string): string {
  let digits = '';
  for (let i = 0; i < code.length; i++) {
    const ch = code.charCodeAt(i);
    if (ch >= 48 && ch <= 57) {
      digits += code[i];
    } else if (ch >= 65 && ch <= 90) {
      digits += String(ch - 55); // A=10 ... Z=35
    }
  }
  return digits;
}

/**
 * Computes ISO 6166 Luhn check digit for an 11-character ISIN prefix (e.g. "US037833100").
 */
export function computeIsinCheckDigit(prefix11: string): number {
  const clean = normalizeIsin(prefix11);
  if (!/^[A-Z]{2}[A-Z0-9]{9}$/.test(clean)) {
    throw new Error('Prefijo ISIN inválido: debe tener 2 letras y 9 caracteres alfanuméricos.');
  }
  const digits = isinToDigits(clean);
  let sum = 0;
  // Double every second digit starting from the rightmost digit of the 11-char expanded string
  for (let i = digits.length - 1, pos = 0; i >= 0; i--, pos++) {
    let val = Number(digits[i]);
    if (pos % 2 === 0) {
      val *= 2;
      if (val > 9) {
        val = Math.floor(val / 10) + (val % 10);
      }
    }
    sum += val;
  }
  return (10 - (sum % 10)) % 10;
}

export function validateIsin(raw: string): { valid: boolean; normalized: string; error?: string } {
  const normalized = normalizeIsin(raw);
  if (!normalized) {
    return {
      valid: false,
      normalized,
      error: 'El código ISIN es obligatorio (12 caracteres, ej. US0378331005).',
    };
  }
  if (!/^[A-Z]{2}[A-Z0-9]{9}[0-9]$/.test(normalized)) {
    return {
      valid: false,
      normalized,
      error: 'Formato ISIN inválido: debe empezar por 2 letras de país, 9 caracteres alfanuméricos y 1 dígito de control.',
    };
  }
  const expectedCheckDigit = computeIsinCheckDigit(normalized.slice(0, 11));
  const actualCheckDigit = Number(normalized[11]);
  if (expectedCheckDigit !== actualCheckDigit) {
    return {
      valid: false,
      normalized,
      error: `Dígito de control ISIN incorrecto (esperado ${expectedCheckDigit}, recibido ${actualCheckDigit}).`,
    };
  }
  return { valid: true, normalized };
}
