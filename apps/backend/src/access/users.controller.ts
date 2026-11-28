import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  Headers,
  Inject,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { Role } from '../generated/prisma/client.js';
import { getDatabase } from './database.js';
import {
  hashPassword,
  parseBody,
  parseEmail,
  parsePassword,
} from './credentials.js';
import { lockUsers, publicUser, SessionService } from './session.service.js';

function roleFrom(value: unknown): Role {
  if (
    value !== Role.ADMIN &&
    value !== Role.SUPERVISOR &&
    value !== Role.CONSULTA
  )
    throw new BadRequestException('Rol inválido');
  return value;
}

function duplicateEmail(error: unknown): never {
  if (
    typeof error === 'object' &&
    error &&
    'code' in error &&
    error.code === 'P2002'
  ) {
    throw new ConflictException('El correo ya está registrado');
  }
  throw error;
}

@Controller('users')
export class UsersController {
  constructor(
    @Inject(SessionService) private readonly sessions: SessionService,
  ) {}

  private async admin(authorization?: string) {
    const session = await this.sessions.authenticate(authorization);
    if (session.user.role !== Role.ADMIN) throw new ForbiddenException();
    return session;
  }

  @Get()
  async list(
    @Headers('authorization') authorization: string,
    @Query('page') page = '1',
  ) {
    await this.admin(authorization);
    if (!/^[1-9]\d{0,5}$/.test(page))
      throw new BadRequestException('Página inválida');
    const db = getDatabase();
    const [users, totalCount] = await db.$transaction([
      db.user.findMany({
        skip: (Number(page) - 1) * 25,
        take: 25,
        orderBy: { id: 'asc' },
      }),
      db.user.count(),
    ]);
    return { items: users.map(publicUser), totalCount };
  }

  @Post()
  async create(
    @Headers('authorization') authorization: string,
    @Body() data: unknown,
  ) {
    const actor = await this.admin(authorization);
    const body = parseBody(data, ['email', 'password', 'role']);
    const email = parseEmail(body.email);
    const password = parsePassword(body.password);
    const role = roleFrom(body.role);
    const passwordHash = await hashPassword(password);
    return getDatabase()
      .$transaction(async (tx) => {
        await lockUsers(tx, actor.userId);
        const fresh = await tx.session.findUnique({
          where: { id: actor.id },
          include: { user: true },
        });
        if (
          !fresh?.user.active ||
          fresh.user.role !== Role.ADMIN ||
          fresh.revokedAt ||
          fresh.expiresAt <= new Date()
        )
          throw new ForbiddenException();
        return publicUser(
          await tx.user.create({ data: { email, passwordHash, role } }),
        );
      })
      .catch(duplicateEmail);
  }

  @Patch(':id')
  async update(
    @Headers('authorization') authorization: string,
    @Param('id') id: string,
    @Body() data: unknown,
  ) {
    const actor = await this.admin(authorization);
    if (!/^[1-9]\d{0,19}$/.test(id) || BigInt(id) > 18_446_744_073_709_551_615n)
      throw new BadRequestException('Usuario inválido');
    const targetId = BigInt(id);
    const body = parseBody(data, ['role', 'active']);
    const role = body.role === undefined ? undefined : roleFrom(body.role);
    const active = body.active;
    if (
      (active !== undefined && typeof active !== 'boolean') ||
      (role === undefined && active === undefined)
    ) {
      throw new BadRequestException('Cambios inválidos');
    }
    if (
      targetId === actor.userId &&
      (active === false || (role && role !== Role.ADMIN))
    ) {
      throw new BadRequestException(
        'Tu cuenta debe seguir activa como administradora',
      );
    }
    return getDatabase().$transaction(async (tx) => {
      await lockUsers(tx, actor.userId, targetId);
      const fresh = await tx.session.findUnique({
        where: { id: actor.id },
        include: { user: true },
      });
      if (
        !fresh?.user.active ||
        fresh.user.role !== Role.ADMIN ||
        fresh.revokedAt ||
        fresh.expiresAt <= new Date()
      )
        throw new ForbiddenException();
      const user = await tx.user.findUnique({ where: { id: targetId } });
      if (!user) throw new NotFoundException();
      if (
        (role === undefined || role === user.role) &&
        (active === undefined || active === user.active)
      )
        return publicUser(user);
      const updated = await tx.user.update({
        where: { id: targetId },
        data: { role, active },
      });
      await tx.session.updateMany({
        where: { userId: targetId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      return publicUser(updated);
    });
  }
}
