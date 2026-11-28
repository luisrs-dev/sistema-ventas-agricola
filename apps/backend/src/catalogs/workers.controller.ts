import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  Inject,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { parseBody } from '../access/credentials.js';
import { getDatabase } from '../access/database.js';
import type { Worker } from '../generated/prisma/client.js';
import { CatalogAccess } from './catalog-access.js';
import {
  listOptions,
  optionalText,
  readActive,
  readDate,
  readId,
  readRut,
  readText,
} from './catalog-input.js';

const fields = [
  'firstNames',
  'lastNames',
  'rut',
  'phone',
  'address',
  'notes',
  'joinedOn',
];
function present(worker: Worker) {
  return {
    ...worker,
    id: worker.id.toString(),
    joinedOn: worker.joinedOn.toISOString().slice(0, 10),
  };
}

@Controller('workers')
export class WorkersController {
  constructor(@Inject(CatalogAccess) private readonly access: CatalogAccess) {}

  @Get()
  async list(
    @Headers('authorization') auth: string,
    @Query('page') page = '1',
    @Query('q') q = '',
    @Query('status') status = 'active',
  ) {
    await this.access.requireOperator(auth);
    const { search, active, skip, take } = listOptions(page, q, status);
    const where = {
      active,
      OR: search
        ? [
            { firstNames: { startsWith: search } },
            { lastNames: { startsWith: search } },
          ]
        : undefined,
    };
    const db = getDatabase();
    const [items, totalCount] = await db.$transaction([
      db.worker.findMany({
        where,
        skip,
        take,
        orderBy: [{ lastNames: 'asc' }, { firstNames: 'asc' }, { id: 'asc' }],
        select: {
          id: true,
          firstNames: true,
          lastNames: true,
          active: true,
          joinedOn: true,
        },
      }),
      db.worker.count({ where }),
    ]);
    return {
      items: items.map((item) => ({
        ...item,
        id: item.id.toString(),
        joinedOn: item.joinedOn.toISOString().slice(0, 10),
      })),
      totalCount,
    };
  }

  @Get(':id')
  async detail(
    @Headers('authorization') auth: string,
    @Param('id') id: string,
  ) {
    await this.access.requireOperator(auth);
    const row = await getDatabase().worker.findUnique({
      where: { id: readId(id) },
    });
    if (!row) throw new NotFoundException('Trabajador no encontrado');
    return present(row);
  }

  @Post()
  async create(@Headers('authorization') auth: string, @Body() value: unknown) {
    await this.access.requireOperator(auth);
    const body = parseBody(value, fields);
    const row = await getDatabase().worker.create({
      data: {
        firstNames: readText(body.firstNames, 120, 'nombres'),
        lastNames: readText(body.lastNames, 120, 'apellidos'),
        joinedOn: readDate(body.joinedOn),
        rut: readRut(body.rut),
        phone: optionalText(body.phone, 40, 'teléfono'),
        address: optionalText(body.address, 255, 'dirección'),
        notes: optionalText(body.notes, 500, 'observaciones'),
      },
    });
    return present(row);
  }

  @Patch(':id')
  async update(
    @Headers('authorization') auth: string,
    @Param('id') id: string,
    @Body() value: unknown,
  ) {
    await this.access.requireOperator(auth);
    const body = parseBody(value, [...fields, 'active']);
    if (!Object.keys(body).length)
      throw new BadRequestException('Ingresa un cambio');
    const row = await getDatabase()
      .worker.update({
        where: { id: readId(id) },
        data: {
          firstNames:
            body.firstNames === undefined
              ? undefined
              : readText(body.firstNames, 120, 'nombres'),
          lastNames:
            body.lastNames === undefined
              ? undefined
              : readText(body.lastNames, 120, 'apellidos'),
          joinedOn:
            body.joinedOn === undefined ? undefined : readDate(body.joinedOn),
          rut: readRut(body.rut),
          phone: optionalText(body.phone, 40, 'teléfono'),
          address: optionalText(body.address, 255, 'dirección'),
          notes: optionalText(body.notes, 500, 'observaciones'),
          active: readActive(body.active),
        },
      })
      .catch((error: unknown) => {
        if (
          typeof error === 'object' &&
          error &&
          'code' in error &&
          error.code === 'P2025'
        )
          throw new NotFoundException('Trabajador no encontrado');
        throw error;
      });
    return present(row);
  }
}
