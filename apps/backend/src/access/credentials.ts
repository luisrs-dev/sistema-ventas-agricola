import { BadRequestException } from '@nestjs/common';
import { argon2, randomBytes, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const derive = promisify(argon2);
const cost = { memory: 19_456, passes: 2, parallelism: 1, tagLength: 32 };
const prefix = '$argon2id$v=19$m=19456,t=2,p=1$';

export function parseBody(
  value: unknown,
  keys: string[],
): Record<string, unknown> {
  if (
    !value ||
    typeof value !== 'object' ||
    Array.isArray(value) ||
    Object.keys(value).some((key) => !keys.includes(key))
  ) {
    throw new BadRequestException('Solicitud inválida');
  }
  return value as Record<string, unknown>;
}

export function parseEmail(value: unknown) {
  if (typeof value !== 'string')
    throw new BadRequestException('Correo inválido');
  const email = value.trim().toLowerCase();
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new BadRequestException('Correo inválido');
  }
  return email;
}

export function parsePassword(value: unknown, min = 12) {
  if (typeof value !== 'string' || value.length < min || value.length > 128) {
    throw new BadRequestException('Contraseña inválida');
  }
  return value;
}

function derivePassword(password: string, salt: Buffer) {
  return derive('argon2id', {
    ...cost,
    message: Buffer.from(password),
    nonce: salt,
  });
}

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  const digest = await derivePassword(password, salt);
  return (
    prefix +
    salt.toString('base64').replace(/=+$/, '') +
    '$' +
    digest.toString('base64').replace(/=+$/, '')
  );
}

export async function verifyPassword(hash: string, password: string) {
  if (!hash.startsWith(prefix)) return false;
  const fields = /^([A-Za-z0-9+/]{22})\$([A-Za-z0-9+/]{43})$/.exec(
    hash.slice(prefix.length),
  );
  if (!fields) return false;
  const actual = await derivePassword(
    password,
    Buffer.from(fields[1], 'base64'),
  );
  return timingSafeEqual(actual, Buffer.from(fields[2], 'base64'));
}
