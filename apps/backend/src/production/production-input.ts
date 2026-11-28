import { BadRequestException } from '@nestjs/common';

export function decimal(value: unknown, digits: number, field: string) {
  if (
    typeof value !== 'string' ||
    !new RegExp(`^\\d{1,${12 - digits}}(?:\\.\\d{1,${digits}})?$`).test(value)
  ) {
    throw new BadRequestException(`Revisa ${field}`);
  }
  const [integer, fraction = ''] = value.split('.');
  const scaled = BigInt(integer + fraction.padEnd(digits, '0'));
  if (scaled === 0n)
    throw new BadRequestException(`${field} debe ser mayor que cero`);
  return BigInt(integer).toString() + '.' + fraction.padEnd(digits, '0');
}

export function calculateAmount(quantity: string, rate: string) {
  const scale = 100_000n;
  const exact =
    BigInt(quantity.replace('.', '')) * BigInt(rate.replace('.', ''));
  return ((exact + scale / 2n) / scale).toString();
}

export function expectedVersion(value: unknown) {
  if (
    typeof value !== 'number' ||
    !Number.isInteger(value) ||
    value < 1 ||
    value >= 4_294_967_295
  )
    throw new BadRequestException('Versión inválida');
  return value;
}

export function currentSantiagoDate() {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'America/Santiago',
  }).format(new Date());
}
