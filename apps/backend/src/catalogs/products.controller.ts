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
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { parseBody } from '../access/credentials.js';
import { getDatabase } from '../access/database.js';
import { ProductCategory, type Product } from '../generated/prisma/client.js';
import { CatalogAccess } from './catalog-access.js';
import {
  listOptions,
  optionalText,
  readActive,
  readId,
  readText,
} from './catalog-input.js';

const fields = ['name', 'category', 'description'];
function present(product: Product) {
  return { ...product, id: product.id.toString() };
}
function category(value: unknown) {
  if (
    value !== ProductCategory.FRUIT &&
    value !== ProductCategory.VEGETABLE &&
    value !== ProductCategory.OTHER
  )
    throw new BadRequestException('Categoría inválida');
  return value;
}
function mapError(error: unknown): never {
  if (typeof error === 'object' && error && 'code' in error) {
    if (error.code === 'P2002')
      throw new ConflictException('Ya existe un producto con ese nombre');
    if (error.code === 'P2025')
      throw new NotFoundException('Producto no encontrado');
  }
  throw error;
}

@Controller('products')
export class ProductsController {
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
    const where = { active, name: search ? { startsWith: search } : undefined };
    const db = getDatabase();
    const [items, totalCount] = await db.$transaction([
      db.product.findMany({
        where,
        skip,
        take,
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
      }),
      db.product.count({ where }),
    ]);
    return { items: items.map(present), totalCount };
  }

  @Post()
  async create(@Headers('authorization') auth: string, @Body() value: unknown) {
    await this.access.requireOperator(auth, true);
    const body = parseBody(value, fields);
    const row = await getDatabase()
      .product.create({
        data: {
          name: readText(body.name, 120, 'nombre'),
          category: category(body.category),
          description: optionalText(body.description, 500, 'descripción'),
        },
      })
      .catch(mapError);
    return present(row);
  }

  @Patch(':id')
  async update(
    @Headers('authorization') auth: string,
    @Param('id') id: string,
    @Body() value: unknown,
  ) {
    await this.access.requireOperator(auth, true);
    const body = parseBody(value, [...fields, 'active']);
    if (!Object.keys(body).length)
      throw new BadRequestException('Ingresa un cambio');
    const row = await getDatabase()
      .product.update({
        where: { id: readId(id) },
        data: {
          name:
            body.name === undefined
              ? undefined
              : readText(body.name, 120, 'nombre'),
          category:
            body.category === undefined ? undefined : category(body.category),
          description: optionalText(body.description, 500, 'descripción'),
          active: readActive(body.active),
        },
      })
      .catch(mapError);
    return present(row);
  }
}
