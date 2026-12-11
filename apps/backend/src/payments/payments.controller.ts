import { createHash, randomUUID } from 'node:crypto';
import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  Headers,
  Inject,
  NotFoundException,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { parseBody } from '../access/credentials.js';
import { getDatabase } from '../access/database.js';
import { SessionService } from '../access/session.service.js';
import { listOptions, readDate, readId } from '../catalogs/catalog-input.js';
import {
  PaymentMethod,
  type Payment,
  type PaymentItem,
  type Prisma,
} from '../generated/prisma/client.js';
import { currentSantiagoDate } from '../production/production-input.js';
import {
  authorizeProduction,
  lockWorker,
  requestKey,
  writeProduction,
} from '../production/production-transaction.js';

function civil(date: Date) {
  return date.toISOString().slice(0, 10);
}
function digest(value: unknown) {
  return createHash('sha256').update(JSON.stringify(value)).digest();
}
function delivery(
  item: Pick<
    PaymentItem,
    | 'productionDate'
    | 'quantity'
    | 'appliedRate'
    | 'generatedAmount'
    | 'unitCode'
  >,
) {
  return {
    productionDate: civil(item.productionDate),
    quantity: item.quantity.toFixed(3),
    appliedRate: item.appliedRate.toFixed(2),
    generatedAmount: item.generatedAmount.toFixed(0),
    unitCode: item.unitCode,
  };
}
function summary(payment: Payment) {
  return {
    id: String(payment.id),
    folio: payment.folio,
    workerId: String(payment.workerId),
    paidOn: civil(payment.paidOn),
    amountPaid: payment.amountPaid.toFixed(0),
    method: payment.method,
  };
}
async function review(tx: Prisma.TransactionClient, workerId: bigint) {
  const worker = await tx.worker.findUnique({
    where: { id: workerId },
    select: { firstNames: true, lastNames: true },
  });
  if (!worker) throw new NotFoundException('Trabajador no encontrado');
  const records = await tx.productionRecord.findMany({
    where: { workerId, voidedAt: null, paymentItem: null },
    include: { product: { select: { name: true } } },
    orderBy: { id: 'asc' },
  });
  const total = records
    .reduce((sum, row) => sum + BigInt(row.generatedAmount.toFixed(0)), 0n)
    .toString();
  const revision = digest(
    records.map((row) => [String(row.id), row.version]),
  ).toString('hex');
  return {
    records,
    total,
    revision,
    workerName: worker.firstNames + ' ' + worker.lastNames,
  };
}

@Controller()
export class PaymentsController {
  constructor(
    @Inject(SessionService) private readonly sessions: SessionService,
  ) {}

  @Get('workers/:id/balance')
  async balance(
    @Headers('authorization') auth: string,
    @Param('id') id: string,
  ) {
    await authorizeProduction(this.sessions, auth, true);
    const balance = await getDatabase().$transaction(
      (tx) => review(tx, readId(id)),
      { isolationLevel: 'RepeatableRead' },
    );
    return {
      total: balance.total,
      revision: balance.revision,
      items: balance.records.map((row) => ({
        ...delivery(row),
        productionId: String(row.id),
        productName: row.product.name,
      })),
    };
  }

  @Get('workers/:id/payments')
  async history(
    @Headers('authorization') auth: string,
    @Param('id') id: string,
    @Query('page') page = '1',
  ) {
    await authorizeProduction(this.sessions, auth, true);
    const workerId = readId(id);
    const { skip, take } = listOptions(page, '', 'all');
    const db = getDatabase();
    const [payments, totalCount] = await db.$transaction([
      db.payment.findMany({
        where: { workerId },
        skip,
        take,
        orderBy: [{ paidOn: 'desc' }, { id: 'desc' }],
      }),
      db.payment.count({ where: { workerId } }),
    ]);
    return { items: payments.map(summary), totalCount };
  }

  @Get('payments/:id')
  async detail(
    @Headers('authorization') auth: string,
    @Param('id') id: string,
  ) {
    await authorizeProduction(this.sessions, auth, true);
    const payment = await getDatabase().payment.findUnique({
      where: { id: readId(id) },
      include: { items: { orderBy: { productionId: 'asc' } } },
    });
    if (!payment) throw new NotFoundException('Pago no encontrado');
    return {
      ...summary(payment),
      receipt: payment.receiptSnapshot,
      items: payment.items.map((row) => ({
        ...delivery(row),
        productionId: String(row.productionId),
        productName: row.productName,
      })),
    };
  }

  @Post('workers/:id/payments')
  async confirm(
    @Headers('authorization') auth: string,
    @Param('id') id: string,
    @Headers('idempotency-key') key: unknown,
    @Body() raw: unknown,
  ) {
    const workerId = readId(id);
    const body = parseBody(raw, ['revision', 'paidOn', 'method']);
    const { revision, method } = body;
    if (typeof revision !== 'string' || !/^[a-f0-9]{64}$/.test(revision))
      throw new BadRequestException('Revisión de saldo inválida');
    if (
      method !== PaymentMethod.CASH &&
      method !== PaymentMethod.TRANSFER &&
      method !== PaymentMethod.OTHER
    )
      throw new BadRequestException('Medio de pago inválido');
    const paidOn = readDate(body.paidOn, 'pago');
    const payloadHash = digest([id, revision, civil(paidOn), method]);
    const confirmationKey = requestKey(key);
    return writeProduction(this.sessions, auth, true, async (tx, actorId) => {
      const identity = {
        actorId,
        operation: 'payment.confirm',
        requestKey: confirmationKey,
      };
      const prior = await tx.idempotencyRequest.findUnique({
        where: { actorId_operation_requestKey: identity },
      });
      if (prior) {
        if (!Buffer.from(prior.payloadHash).equals(payloadHash))
          throw new ConflictException('La clave corresponde a otro pago');
        return prior.result;
      }
      await lockWorker(tx, workerId);
      const balance = await review(tx, workerId);
      if (revision !== balance.revision || !balance.records.length)
        throw new ConflictException(
          'El saldo cambió. Vuelve a revisar las entregas pendientes.',
        );
      if (
        civil(paidOn) > currentSantiagoDate() ||
        balance.records.some((row) => row.productionDate > paidOn)
      )
        throw new BadRequestException(
          'La fecha de pago debe estar entre la última entrega y hoy',
        );
      if (balance.total.length > 20)
        throw new ConflictException('El total supera el límite de registro');
      const payment = await tx.payment.create({
        data: {
          folio: 'P-' + randomUUID(),
          workerId,
          createdBy: actorId,
          paidOn,
          method,
          calculatedTotal: balance.total,
          amountPaid: balance.total,
          receiptSnapshot: {
            businessName: 'Gestión agrícola',
            workerName: balance.workerName,
          },
        },
      });
      await tx.paymentItem.createMany({
        data: balance.records.map((row) => ({
          paymentId: payment.id,
          productionId: row.id,
          productionDate: row.productionDate,
          productName: row.product.name,
          unitCode: row.unitCode,
          quantity: row.quantity,
          appliedRate: row.appliedRate,
          generatedAmount: row.generatedAmount,
        })),
      });
      const result = summary(payment);
      await tx.auditEvent.create({
        data: {
          actorId,
          action: 'payment.confirmed',
          entityType: 'payment',
          entityId: payment.id,
          after: { ...result, deliveryCount: balance.records.length },
        },
      });
      await tx.idempotencyRequest.create({
        data: { ...identity, payloadHash, result },
      });
      return result;
    });
  }
}
