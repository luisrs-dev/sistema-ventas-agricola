import { Module } from '@nestjs/common';
import { HealthController } from './health.controller.js';
import { AuthController } from './access/auth.controller.js';
import { UsersController } from './access/users.controller.js';
import { SessionService } from './access/session.service.js';
import { CatalogAccess } from './catalogs/catalog-access.js';
import { ProductsController } from './catalogs/products.controller.js';
import { WorkersController } from './catalogs/workers.controller.js';
import { ProductionController } from './production/production.controller.js';
import { PaymentsController } from './payments/payments.controller.js';

@Module({
  controllers: [
    HealthController,
    AuthController,
    UsersController,
    WorkersController,
    ProductsController,
    ProductionController,
    PaymentsController,
  ],
  providers: [SessionService, CatalogAccess],
})
export class AppModule {}
