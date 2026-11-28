import { createHash, randomBytes, randomUUID } from 'node:crypto';
import {
  Injectable,
  UnauthorizedException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { jwtVerify, SignJWT } from 'jose';
import type { Prisma, User } from '../generated/prisma/client.js';
import { getDatabase } from './database.js';
import { hashPassword, verifyPassword } from './credentials.js';

export const refreshLifetime = 7 * 24 * 60 * 60;
const issuer = 'agricultural-management';
const audience = 'agricultural-web';
let localSecret: Buffer | undefined;

function signingKey() {
  const secret = process.env.AUTH_JWT_SECRET;
  if (secret && Buffer.byteLength(secret) >= 32) return Buffer.from(secret);
  if (secret || process.env.NODE_ENV === 'production')
    throw new Error('AUTH_JWT_SECRET requires at least 32 bytes');
  return (localSecret ??= randomBytes(32));
}

export function publicUser(user: User) {
  return {
    id: user.id.toString(),
    email: user.email,
    role: user.role,
    active: user.active,
  };
}

function digest(token: string) {
  return createHash('sha256').update(token).digest();
}

export async function lockUsers(
  tx: Prisma.TransactionClient,
  ...ids: bigint[]
) {
  for (const id of [...new Set(ids)].sort((a, b) =>
    a < b ? -1 : a > b ? 1 : 0,
  )) {
    await tx.$queryRaw`SELECT id FROM users WHERE id = ${id} FOR UPDATE`;
  }
}

async function issueSession(
  tx: Prisma.TransactionClient,
  user: User,
  familyId: string = randomUUID(),
  expiresAt = new Date(Date.now() + refreshLifetime * 1000),
) {
  const token = randomBytes(32).toString('base64url');
  const session = await tx.session.create({
    data: {
      id: randomUUID(),
      userId: user.id,
      familyId,
      expiresAt,
      refreshTokenHash: digest(token),
    },
  });
  const accessToken = await new SignJWT({})
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setIssuer(issuer)
    .setAudience(audience)
    .setSubject(session.id)
    .setIssuedAt()
    .setExpirationTime('5m')
    .sign(signingKey());
  return { token, expiresAt, accessToken, user: publicUser(user) };
}

@Injectable()
export class SessionService {
  private dummyHash?: Promise<string>;

  async login(email: string, password: string) {
    const db = getDatabase();
    const candidate = await db.user.findUnique({ where: { email } });
    const passwordHash =
      candidate?.passwordHash ??
      (await (this.dummyHash ??= hashPassword(randomUUID())));
    if (!(await verifyPassword(passwordHash, password)) || !candidate?.active) {
      throw new UnauthorizedException('Correo o contraseña incorrectos');
    }
    return db.$transaction(async (tx) => {
      await lockUsers(tx, candidate.id);
      const user = await tx.user.findUnique({ where: { id: candidate.id } });
      if (!user?.active || user.passwordHash !== passwordHash)
        throw new UnauthorizedException();
      return issueSession(tx, user);
    });
  }

  async refresh(token: string) {
    const db = getDatabase();
    const refreshTokenHash = digest(token);
    const candidate = await db.session.findUnique({
      where: { refreshTokenHash },
    });
    if (!candidate) throw new UnauthorizedException();
    const result = await db.$transaction(async (tx) => {
      await lockUsers(tx, candidate.userId);
      const session = await tx.session.findUnique({
        where: { id: candidate.id },
        include: { user: true },
      });
      if (
        !session ||
        session.revokedAt ||
        session.expiresAt <= new Date() ||
        !session.user.active
      )
        return null;
      if (session.usedAt) {
        await tx.session.updateMany({
          where: { familyId: session.familyId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
        return null;
      }
      await tx.session.update({
        where: { id: session.id },
        data: { usedAt: new Date() },
      });
      return issueSession(
        tx,
        session.user,
        session.familyId,
        session.expiresAt,
      );
    });
    if (!result) throw new UnauthorizedException();
    return result;
  }

  async logout(token: string) {
    const db = getDatabase();
    const session = await db.session.findUnique({
      where: { refreshTokenHash: digest(token) },
    });
    if (!session) return;
    await db.$transaction(async (tx) => {
      await lockUsers(tx, session.userId);
      await tx.session.updateMany({
        where: { familyId: session.familyId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    });
  }

  async authenticate(authorization?: string) {
    const token = authorization?.match(/^Bearer ([^ ]+)$/)?.[1];
    if (!token) throw new UnauthorizedException();
    const id = await jwtVerify(token, signingKey(), {
      algorithms: ['HS256'],
      issuer,
      audience,
      requiredClaims: ['exp', 'sub'],
    })
      .then(({ payload }) => payload.sub)
      .catch(() => undefined);
    if (!id) throw new UnauthorizedException();
    const session = await getDatabase().session.findUnique({
      where: { id },
      include: { user: true },
    });
    if (
      !session?.user.active ||
      session.revokedAt ||
      session.expiresAt <= new Date()
    ) {
      throw new UnauthorizedException();
    }
    return session;
  }

  async changePassword(
    session: Awaited<ReturnType<SessionService['authenticate']>>,
    current: string,
    replacement: string,
  ) {
    if (!(await verifyPassword(session.user.passwordHash, current)))
      throw new UnprocessableEntityException('Contraseña actual incorrecta');
    const passwordHash = await hashPassword(replacement);
    await getDatabase().$transaction(async (tx) => {
      await lockUsers(tx, session.userId);
      const fresh = await tx.session.findUnique({
        where: { id: session.id },
        include: { user: true },
      });
      if (
        !fresh?.user.active ||
        fresh.revokedAt ||
        fresh.expiresAt <= new Date() ||
        fresh.user.passwordHash !== session.user.passwordHash
      )
        throw new UnauthorizedException();
      await tx.user.update({
        where: { id: session.userId },
        data: { passwordHash },
      });
      await tx.session.updateMany({
        where: { userId: session.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    });
  }
}
