import {
  BadRequestException,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import { getDatabase } from '../access/database.js';
import { lockUsers, type SessionService } from '../access/session.service.js';
import type { Prisma } from '../generated/prisma/client.js';

export async function authorizeProduction(
  sessions: SessionService,
  auth: string,
  adminOnly = false,
) {
  const session = await sessions.authenticate(auth);
  if (
    session.user.role !== 'ADMIN' &&
    (adminOnly || session.user.role !== 'SUPERVISOR')
  )
    throw new ForbiddenException();
  return session;
}

export async function writeProduction<T>(
  sessions: SessionService,
  auth: string,
  adminOnly: boolean,
  action: (
    tx: Prisma.TransactionClient,
    actorId: bigint,
    role: string,
  ) => Promise<T>,
) {
  const session = await authorizeProduction(sessions, auth, adminOnly);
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

export async function lockWorker(tx: Prisma.TransactionClient, id: bigint) {
  await tx.$queryRaw`SELECT id FROM workers WHERE id = ${id} FOR UPDATE`;
}

export function requestKey(value: unknown) {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_-]{16,80}$/.test(value))
    throw new BadRequestException('Clave de guardado inválida');
  return value;
}
