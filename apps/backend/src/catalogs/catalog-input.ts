import { BadRequestException } from '@nestjs/common';

export function readText(
  value: unknown,
  max: number,
  field: string,
  optional = false,
) {
  if (
    typeof value !== 'string' ||
    value.trim().length > max ||
    (!optional && !value.trim())
  ) {
    throw new BadRequestException(`Revisa el campo ${field}`);
  }
  return value.trim();
}

export function optionalText(value: unknown, max: number, field: string) {
  return value === undefined
    ? undefined
    : value === null
      ? null
      : readText(value, max, field, true) || null;
}

export function readId(value: string) {
  if (
    !/^[1-9]\d{0,19}$/.test(value) ||
    BigInt(value) > 18_446_744_073_709_551_615n
  )
    throw new BadRequestException('Identificador inválido');
  return BigInt(value);
}

export function readActive(value: unknown) {
  if (value !== undefined && typeof value !== 'boolean')
    throw new BadRequestException('Estado inválido');
  return value;
}

export function listOptions(page: unknown, q: unknown, status: unknown) {
  if (typeof page !== 'string' || !/^[1-9]\d{0,5}$/.test(page))
    throw new BadRequestException('Página inválida');
  if (status !== 'active' && status !== 'inactive' && status !== 'all')
    throw new BadRequestException('Estado inválido');
  const search = readText(q, 120, 'búsqueda', true).replace(/[\\%_]/g, '\\$&');
  return {
    search,
    active: status === 'all' ? undefined : status === 'active',
    skip: (Number(page) - 1) * 25,
    take: 25,
  };
}

export function readDate(value: unknown, field = 'ingreso') {
  if (
    typeof value === 'string' &&
    /^(?:19|[2-9]\d)\d{2}-\d{2}-\d{2}$/.test(value)
  ) {
    const date = new Date(value + 'T00:00:00Z');
    if (
      !Number.isNaN(date.getTime()) &&
      date.toISOString().slice(0, 10) === value
    )
      return date;
  }
  throw new BadRequestException(`Fecha de ${field} inválida`);
}

export function readRut(value: unknown) {
  const input = optionalText(value, 15, 'RUT');
  if (!input) return input;
  const normalized = input.replace(/[.\s-]/g, '').toUpperCase();
  if (!/^[1-9]\d{0,7}[\dK]$/.test(normalized))
    throw new BadRequestException('RUT inválido');
  const number = normalized.slice(0, -1);
  const sum = [...number]
    .reverse()
    .reduce(
      (total, digit, index) => total + Number(digit) * (2 + (index % 6)),
      0,
    );
  const remainder = 11 - (sum % 11);
  const expected =
    remainder === 11 ? '0' : remainder === 10 ? 'K' : String(remainder);
  if (normalized.at(-1) !== expected)
    throw new BadRequestException('RUT inválido');
  return number + '-' + expected;
}
