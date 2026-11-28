import { createHash } from 'node:crypto';
import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  Headers,
  HttpCode,
  Inject,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  UnauthorizedException,
} from '@nestjs/common';
import { parseBody } from '../access/credentials.js';
import { getDatabase } from '../access/database.js';
import { lockUsers, SessionService } from '../access/session.service.js';
import {
  listOptions,
  optionalText,
  readDate,
  readId,
  readText,
} from '../catalogs/catalog-input.js';
import type { Prisma, ProductionRecord } from '../generated/prisma/client.js';
import {
  calculateAmount,
  currentSantiagoDate,
  decimal,
  expectedVersion,
} from './production-input.js';

const relations = {
  worker: { select: { firstNames: true, lastNames: true } },
  product: { select: { name: true } },
} as const;
type Delivery = Prisma.ProductionRecordGetPayload<{
  include: typeof relations;
}>;

function snapshot(row: ProductionRecord) {
  return {
    id: row.id.toString(),
    workerId: row.workerId.toString(),
    productId: row.productId.toString(),
    productionDate: row.productionDate.toISOString().slice(0, 10),
    unitCode: row.unitCode,
    quantity: row.quantity.toFixed(3),
    appliedRate: row.appliedRate.toFixed(2),
    generatedAmount: row.generatedAmount.toFixed(0),
    version: row.version,
    voidedAt: row.voidedAt?.toISOString() ?? null,
  };
}

function present(row: Delivery) {
  return {
    ...snapshot(row),
    workerName: row.worker.firstNames + ' ' + row.worker.lastNames,
    productName: row.product.name,
    notes: row.notes,
    recordedAt: row.recordedAt.toISOString(),
  };
}

function checkCaptureDate(value: string, role: string) {
  const today = currentSantiagoDate();
  if (value > today)
    throw new BadRequestException('La fecha de entrega no puede ser futura');
  if (value < today && role !== 'ADMIN')
    throw new ForbiddenException(
      'Solo Administración registra fechas anteriores',
    );
}

function requestKey(value: unknown) {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_-]{16,80}$/.test(value))
    throw new BadRequestException('Clave de guardado inválida');
  return value;
}

function bodyId(value: unknown) {
  if (typeof value !== 'string')
    throw new BadRequestException('Identificador inválido');
  return readId(value);
}

async function lockWorker(tx: Prisma.TransactionClient, id: bigint) {
  await tx.$queryRaw`SELECT id FROM workers WHERE id = ${id} FOR UPDATE`;
}

async function audit(
  tx: Prisma.TransactionClient,
  actorId: bigint,
  action: string,
  row: ProductionRecord,
  before?: ProductionRecord,
  reason?: string,
) {
  await tx.auditEvent.create({
    data: {
      actorId,
      action,
      entityType: 'production_record',
      entityId: row.id,
      before: before ? snapshot(before) : undefined,
      after: { ...snapshot(row), ...(reason ? { reason } : {}) },
    },
  });
}

@Controller('production-records')
export class ProductionController {
  constructor(
    @Inject(SessionService) private readonly sessions: SessionService,
  ) {}

  private async authorize(auth: string, adminOnly = false) {
    const session = await this.sessions.authenticate(auth);
    if (
      session.user.role !== 'ADMIN' &&
      (adminOnly || session.user.role !== 'SUPERVISOR')
    )
      throw new ForbiddenException();
    return session;
  }

  private async write<T>(
    auth: string,
    adminOnly: boolean,
    action: (
      tx: Prisma.TransactionClient,
      actorId: bigint,
      role: string,
    ) => Promise<T>,
  ) {
    const session = await this.authorize(auth, adminOnly);
    for (let attempt = 0; ; attempt += 1) {
      try {
        return await getDatabase().$transaction(
          async (tx) => {
            await lockUsers(tx, session.userId);
            const fresh = await tx.session.findUnique({
              where: { id: session.id },
              include: { user: true },
            });
            if (
              !fresh?.user.active ||
              fresh.revokedAt ||
              fresh.expiresAt <= new Date()
            )
              throw new UnauthorizedException();
            if (
              fresh.user.role !== 'ADMIN' &&
              (adminOnly || fresh.user.role !== 'SUPERVISOR')
            )
              throw new ForbiddenException();
            return action(tx, fresh.userId, fresh.user.role);
          },
          { isolationLevel: 'ReadCommitted' },
        );
      } catch (error) {
        if (
          attempt >= 2 ||
          !error ||
          typeof error !== 'object' ||
          !('code' in error) ||
          error.code !== 'P2034'
        )
          throw error;
      }
    }
  }

  @Get()
  async list(
    @Headers('authorization') auth: string,
    @Query('page') page = '1',
    @Query('status') status = 'active',
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('workerId') workerId?: string,
    @Query('productId') productId?: string,
  ) {
    await this.authorize(auth);
    const { skip, take } = listOptions(page, '', status);
    const start = from === undefined ? undefined : readDate(from, 'inicio');
    const end = to === undefined ? undefined : readDate(to, 'fin');
    if (start && end && start > end)
      throw new BadRequestException('Rango de fechas inválido');
    const where: Prisma.ProductionRecordWhereInput = {
      productionDate: { gte: start, lte: end },
      workerId: workerId === undefined ? undefined : bodyId(workerId),
      productId: productId === undefined ? undefined : bodyId(productId),
      voidedAt:
        status === 'all'
          ? undefined
          : status === 'active'
            ? null
            : { not: null },
    };
    const db = getDatabase();
    const [rows, totalCount] = await db.$transaction([
      db.productionRecord.findMany({
        where,
        skip,
        take,
        include: relations,
        orderBy: [{ productionDate: 'desc' }, { id: 'desc' }],
      }),
      db.productionRecord.count({ where }),
    ]);
    return { items: rows.map(present), totalCount };
  }

  @Post()
  async create(
    @Headers('authorization') auth: string,
    @Headers('idempotency-key') keyHeader: unknown,
    @Body() value: unknown,
  ) {
    const key = requestKey(keyHeader);
    const body = parseBody(value, [
      'workerId',
      'productId',
      'productionDate',
      'quantity',
      'appliedRate',
      'notes',
    ]);
    const workerId = bodyId(body.workerId);
    const productId = bodyId(body.productId);
    const productionDate = readDate(body.productionDate, 'entrega');
    const civilDate = productionDate.toISOString().slice(0, 10);
    const quantity = decimal(body.quantity, 3, 'los kilos');
    const appliedRate = decimal(body.appliedRate, 2, 'el precio por kilo');
    const notes = optionalText(body.notes, 500, 'observaciones') ?? null;
    const payloadHash = createHash('sha256')
      .update(
        JSON.stringify([
          String(workerId),
          String(productId),
          civilDate,
          quantity,
          appliedRate,
          notes,
        ]),
      )
      .digest();
    return this.write(auth, false, async (tx, actorId, role) => {
      const identity = {
        actorId,
        operation: 'production.create',
        requestKey: key,
      };
      const prior = await tx.idempotencyRequest.findUnique({
        where: { actorId_operation_requestKey: identity },
      });
      if (prior) {
        if (!Buffer.from(prior.payloadHash).equals(payloadHash))
          throw new ConflictException('Esta clave corresponde a otra entrega');
        return prior.result;
      }
      checkCaptureDate(civilDate, role);
      await lockWorker(tx, workerId);
      await tx.$queryRaw`SELECT id FROM products WHERE id = ${productId} FOR UPDATE`;
      const worker = await tx.worker.findUnique({ where: { id: workerId } });
      const product = await tx.product.findUnique({ where: { id: productId } });
      if (!worker?.active || !product?.active)
        throw new ConflictException(
          'Selecciona un trabajador y un producto activos',
        );
      const row = await tx.productionRecord.create({
        include: relations,
        data: {
          workerId,
          productId,
          productionDate,
          quantity,
          appliedRate,
          generatedAmount: calculateAmount(quantity, appliedRate),
          notes,
          createdBy: actorId,
          unitCode: product.unitCode,
        },
      });
      const result = present(row);
      await audit(tx, actorId, 'production.created', row);
      await tx.idempotencyRequest.create({
        data: { ...identity, payloadHash, result },
      });
      return result;
    });
  }

  private async lockRecord(
    tx: Prisma.TransactionClient,
    id: bigint,
    version: number,
  ) {
    const owner = await tx.productionRecord.findUnique({
      where: { id },
      select: { workerId: true },
    });
    if (!owner) throw new NotFoundException('Entrega no encontrada');
    await lockWorker(tx, owner.workerId);
    await tx.$queryRaw`SELECT id FROM production_records WHERE id = ${id} FOR UPDATE`;
    const record = await tx.productionRecord.findUniqueOrThrow({
      where: { id },
    });
    if (record.version !== version || record.voidedAt)
      throw new ConflictException(
        'La entrega cambió. Actualiza la lista y vuelve a revisarla.',
      );
    return record;
  }

  @Patch(':id')
  async update(
    @Headers('authorization') auth: string,
    @Param('id') value: string,
    @Body() raw: unknown,
  ) {
    const id = readId(value);
    const body = parseBody(raw, [
      'version',
      'productionDate',
      'quantity',
      'appliedRate',
      'notes',
    ]);
    const version = expectedVersion(body.version);
    const date =
      body.productionDate === undefined
        ? undefined
        : readDate(body.productionDate, 'entrega');
    const quantity =
      body.quantity === undefined
        ? undefined
        : decimal(body.quantity, 3, 'los kilos');
    const rate =
      body.appliedRate === undefined
        ? undefined
        : decimal(body.appliedRate, 2, 'el precio por kilo');
    const notes = optionalText(body.notes, 500, 'observaciones');
    if (
      date === undefined &&
      quantity === undefined &&
      rate === undefined &&
      notes === undefined
    )
      throw new BadRequestException('Ingresa un cambio');
    return this.write(auth, true, async (tx, actorId, role) => {
      const previous = await this.lockRecord(tx, id, version);
      if (date) checkCaptureDate(date.toISOString().slice(0, 10), role);
      const appliedRate = rate ?? previous.appliedRate.toFixed(2);
      const row = await tx.productionRecord.update({
        where: { id },
        include: relations,
        data: {
          productionDate: date,
          quantity,
          appliedRate: rate,
          notes,
          version: { increment: 1 },
          generatedAmount: calculateAmount(
            quantity ?? previous.quantity.toFixed(3),
            appliedRate,
          ),
        },
      });
      await audit(tx, actorId, 'production.updated', row, previous);
      return present(row);
    });
  }

  @Post(':id/void')
  @HttpCode(200)
  async voidDelivery(
    @Headers('authorization') auth: string,
    @Param('id') value: string,
    @Body() raw: unknown,
  ) {
    const id = readId(value);
    const body = parseBody(raw, ['version', 'reason']);
    const version = expectedVersion(body.version);
    const reason = readText(body.reason, 500, 'motivo');
    return this.write(auth, true, async (tx, actorId) => {
      const previous = await this.lockRecord(tx, id, version);
      const row = await tx.productionRecord.update({
        where: { id },
        include: relations,
        data: { voidedAt: new Date(), version: { increment: 1 } },
      });
      await audit(tx, actorId, 'production.voided', row, previous, reason);
      return present(row);
    });
  }
}
