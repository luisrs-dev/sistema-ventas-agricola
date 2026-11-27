# Arquitectura propuesta

SPA Angular y API REST NestJS como monolito modular con MySQL InnoDB. Nginx sirve la SPA y enruta `/api/v1` al backend en el mismo origen. El backend concentra validación, permisos y reglas de negocio. Mantener módulos `auth`, `users`, `workers`, `products`, `rates`, `production`, `payments`, `reporting`, `audit` y `settings`. Los módulos de escritura exponen servicios explícitos. Pagos coordina elegibilidad de producción y auditoría en una transacción; reportes utiliza consultas de lectura. Evitar dependencias circulares.

```mermaid
flowchart LR
  U[Teléfono o computador] -->|HTTPS| N[Nginx]
  N --> A[Angular SPA]
  N -->|REST /api/v1| B[NestJS modular]
  B -->|Prisma y SQL parametrizado| M[(MySQL InnoDB)]
  M --> R[Respaldo cifrado externo]
```

## Versiones candidatas al 27 de noviembre de 2026

| Componente | Base propuesta | Motivo y referencia oficial |
|---|---|---|
| Angular, CLI y Material | 22.x alineados; TS 6.0.x estricto; RxJS 7.x desde 7.4 | Línea activa, standalone, Signals para estado local, Reactive Forms y rutas lazy. [Angular](https://angular.dev/reference/versions) · [Material](https://github.com/angular/components/releases) |
| Node.js | 24 LTS, 24.15 o superior en la misma línea | Runtime común compatible con las herramientas Angular y Nest. [Node.js](https://nodejs.org/en/about/previous-releases) |
| NestJS | 12.x, TypeScript 6.0.x, ESM | API versionada, DTOs y OpenAPI; validar ecosistema Jest y Swagger con compilación de Fase 1. [Compatibilidad y migración](https://docs.nestjs.com/migration-guide) |
| Prisma ORM | 7.x estable, cliente y CLI en el mismo parche | Prisma 8 aún figura como candidato y el soporte MySQL en esa línea figura en vista previa. Validar adaptador MySQL, TS y Nest juntos. [Estado de Prisma](https://www.prisma.io/docs/orm/release-status) · [MySQL en Prisma 7](https://www.prisma.io/docs/orm/v7/core-concepts/supported-databases) |
| MySQL | 8.4 LTS, InnoDB | Decimales exactos, claves foráneas y bloqueo por fila. [Manual MySQL](https://dev.mysql.com/doc/refman/8.4/en/internal-locking.html) |
| pnpm | 12.x | Workspaces y un solo lockfile. [pnpm](https://pnpm.io/installation) |
| UI | Angular Material 22.x y Tailwind CSS 4.x para layout | Probar los teléfonos del cliente contra los requisitos de navegador. [Tailwind](https://tailwindcss.com/docs/compatibility) |

Fijar parches y lockfile tras comprobar dependencias, compilación, generación del cliente, migración sobre MySQL y ejecución de Jest y Playwright en la Fase 1. Usar DTOs versionados y reservar la generación de cliente OpenAPI para cuando el contrato tenga consumidores suficientes para justificarla.

## Estructura al avanzar el proyecto

```text
AGENTS.md
README.md
docs/
apps/
  frontend/
  backend/
    prisma/
infrastructure/
  docker/
  nginx/
.github/workflows/
.agents/skills/
.env.example
docker-compose.yml
pnpm-workspace.yaml
pnpm-lock.yaml
package.json
```

Un solo workspace facilita cambios coordinados entre API y SPA con un pipeline. Las aplicaciones tienen límites propios y pueden desplegarse por separado. Añadir paquetes compartidos con una necesidad concreta. Operar inicialmente sin servicios auxiliares. Una futura versión multiempresa requerirá diseñar aislamiento, claves, permisos, migración de datos y restauración por empresa; estimarlo cuando exista demanda.
