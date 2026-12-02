import { Injectable } from '@nestjs/common';
import * as crypto from 'crypto';

export interface JwtPayload {
  sub: string;
  companyId: string;
  email: string;
  roles: string[];
  permissions: string[];
  mfaVerified: boolean;
  sessionId: string;
  exp: number;
  iat: number;
}

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

@Injectable()
export class CryptoService {
  private readonly jwtSecret = process.env.JWT_SECRET || 'dev-only-change-in-production-32bytes';
  private readonly encKey = crypto
    .createHash('sha256')
    .update(process.env.ENCRYPTION_KEY || this.jwtSecret)
    .digest();

  hashPassword(password: string): string {
    const salt = crypto.randomBytes(16).toString('hex');
    const derived = crypto.scryptSync(password, salt, 64).toString('hex');
    return `${salt}:${derived}`;
  }

  verifyPassword(password: string, storedHash: string): boolean {
    const [salt, keyHex] = storedHash.split(':');
    if (!salt || !keyHex) return false;
    const derived = crypto.scryptSync(password, salt, 64);
    const keyBuf = Buffer.from(keyHex, 'hex');
    if (derived.length !== keyBuf.length) return false;
    return crypto.timingSafeEqual(derived, keyBuf);
  }

  sha256(value: string): string {
    return crypto.createHash('sha256').update(value).digest('hex');
  }

  randomToken(bytes = 32): string {
    return crypto.randomBytes(bytes).toString('hex');
  }

  encryptSecret(plainText: string): string {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', this.encKey, iv);
    const encrypted = Buffer.concat([cipher.update(plainText, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
  }

  decryptSecret(cipherText: string): string {
    const [ivHex, tagHex, dataHex] = cipherText.split(':');
    if (!ivHex || !tagHex || !dataHex) throw new Error('Invalid encrypted payload');
    const decipher = crypto.createDecipheriv('aes-256-gcm', this.encKey, Buffer.from(ivHex, 'hex'));
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    return Buffer.concat([decipher.update(Buffer.from(dataHex, 'hex')), decipher.final()]).toString('utf8');
  }

  signJwt(payload: Omit<JwtPayload, 'iat' | 'exp'>, ttlSeconds = 900): string {
    const now = Math.floor(Date.now() / 1000);
    const fullPayload: JwtPayload = { ...payload, iat: now, exp: now + ttlSeconds };
    const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
    const body = Buffer.from(JSON.stringify(fullPayload)).toString('base64url');
    const sig = crypto.createHmac('sha256', this.jwtSecret).update(`${header}.${body}`).digest('base64url');
    return `${header}.${body}.${sig}`;
  }

  verifyJwt(token: string): JwtPayload {
    const parts = token.split('.');
    if (parts.length !== 3) throw new Error('Malformed JWT');
    const [header, body, sig] = parts;
    const expected = crypto.createHmac('sha256', this.jwtSecret).update(`${header}.${body}`).digest('base64url');
    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expected);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      throw new Error('Invalid JWT signature');
    }
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as JwtPayload;
    if (payload.exp < Math.floor(Date.now() / 1000)) {
      throw new Error('JWT expired');
    }
    return payload;
  }

  generateTotpSecret(length = 20): string {
    const bytes = crypto.randomBytes(length);
    let out = '';
    for (let i = 0; i < bytes.length; i++) {
      out += BASE32_ALPHABET[bytes[i] % 32];
    }
    return out;
  }

  generateTotpCode(base32Secret: string, timestampMs = Date.now()): string {
    const key = this.decodeBase32(base32Secret);
    const counter = Math.floor(timestampMs / 1000 / 30);
    const buf = Buffer.alloc(8);
    buf.writeBigUInt64BE(BigInt(counter));
    const hmac = crypto.createHmac('sha1', key).update(buf).digest();
    const offset = hmac[hmac.length - 1] & 0x0f;
    const code =
      ((hmac[offset] & 0x7f) << 24) |
      ((hmac[offset + 1] & 0xff) << 16) |
      ((hmac[offset + 2] & 0xff) << 8) |
      (hmac[offset + 3] & 0xff);
    return (code % 1_000_000).toString().padStart(6, '0');
  }

  verifyTotpCode(base32Secret: string, code: string, windowSteps = 1): boolean {
    const now = Date.now();
    for (let w = -windowSteps; w <= windowSteps; w++) {
      const candidate = this.generateTotpCode(base32Secret, now + w * 30_000);
      if (candidate === code.trim()) return true;
    }
    return false;
  }

  private decodeBase32(input: string): Buffer {
    const clean = input.toUpperCase().replace(/=+$/, '');
    let bits = 0;
    let value = 0;
    const bytes: number[] = [];
    for (const ch of clean) {
      const idx = BASE32_ALPHABET.indexOf(ch);
      if (idx === -1) continue;
      value = (value << 5) | idx;
      bits += 5;
      if (bits >= 8) {
        bytes.push((value >>> (bits - 8)) & 0xff);
        bits -= 8;
      }
    }
    return Buffer.from(bytes);
  }
}
