import { TOTP, Secret } from 'otpauth';

export function generateTotpSecret(label: string, issuer = 'CS'): { secret: string; uri: string } {
  const secret = new Secret({ size: 20 });
  const totp = new TOTP({
    issuer,
    label,
    algorithm: 'SHA1',
    digits: 6,
    period: 30,
    secret,
  });
  return { secret: secret.base32, uri: totp.toString() };
}

export function verifyTotp(secretBase32: string, code: string): boolean {
  if (!/^\d{6}$/.test(code)) return false;
  const totp = new TOTP({
    algorithm: 'SHA1',
    digits: 6,
    period: 30,
    secret: Secret.fromBase32(secretBase32),
  });
  // allow ±1 window for clock drift
  return totp.validate({ token: code, window: 1 }) !== null;
}

export function generateBackupCodes(count = 10): string[] {
  const codes: string[] = [];
  for (let i = 0; i < count; i++) {
    const part = () =>
      Math.random()
        .toString(36)
        .replace(/[^0-9a-z]/g, '')
        .slice(0, 4)
        .toUpperCase()
        .padEnd(4, '0');
    codes.push(`${part()}-${part()}`);
  }
  return codes;
}
