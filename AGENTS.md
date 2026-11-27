# Instrucciones del repositorio

Sistema agrícola chileno para registrar producción, conservar tarifas aplicadas y controlar pagos trazables a trabajadores. Los trabajadores representan personas del negocio y los usuarios representan cuentas de acceso.

## Estado y documentación

Fase 0 preparada para aprobación. Antes de iniciar Fase 1, obtener la aprobación del usuario. Consultar el [índice](README.md), las [reglas de negocio](docs/business/business-rules.md), el [modelo](docs/database/data-model.md) y las [decisiones](docs/adr/README.md) según la tarea. Mantener un solo AGENTS.md mientras alcance para ambas aplicaciones.

## Convenciones de desarrollo

- Workspace previsto con `apps/frontend` en Angular, `apps/backend` en NestJS modular, Prisma con MySQL y `docs/` para documentación. Contrato REST `/api/v1` con DTOs y permisos de backend. Mantener el ORM dentro del backend.
- Código, nombres técnicos y comandos en inglés. Explicaciones y documentación del negocio en español. Usar TypeScript estricto, formateo coherente y límites claros entre módulos.
- Comandos previstos para Fase 1, aún sin scripts ni dependencias en esta fase. Instalar con `pnpm install`, ejecutar base con `docker compose up -d mysql`, desarrollar con `pnpm dev` y verificar con `pnpm lint`, `pnpm build`, `pnpm test` y `pnpm test:e2e`. En CI usar `pnpm install --frozen-lockfile`.
- Revisar código y documentación antes de editar. Justificar dependencias. Agregar migraciones nuevas en vez de editar migraciones aplicadas. Pedir aprobación para cambios arquitectónicos importantes y operaciones destructivas. Commits, pushes y despliegues requieren autorización.
- Revisar seguridad y datos personales según la [guía](docs/security/security-guidelines.md). Usar datos sintéticos y nunca incluir credenciales, datos personales de prueba reales, tokens o contraseñas en repositorio ni logs.
- En trabajo financiero verificar cálculo decimal, tarifa histórica, permisos, transacciones y prevención de asignaciones simultáneas. Documentar el impacto de cambios de reglas. Las invalidaciones se auditan y el detalle histórico se conserva.

## Definición de terminado

Cumplir aceptación del backlog, revisar diffs y ejecutar lint, compilación y pruebas relevantes según la fase. Agregar pruebas cuando el cambio afecta una regla crítica o carece de cobertura adecuada. Actualizar contratos y documentación afectada, registrar decisiones en ADR e informar supuestos, riesgos, resultados y verificaciones pendientes. Declarar resultados de pruebas solamente si se ejecutaron.

## Skill del proyecto

Usar [financial-integrity](.agents/skills/financial-integrity/SKILL.md) al cambiar tarifas, redondeo, confirmación, reversión o elegibilidad de pagos. Codex descubre skills del repositorio bajo `.agents/skills/` con `SKILL.md` y metadatos `name` y `description`. [Guía oficial](https://developers.openai.com/codex/skills)

Las pautas de Angular, NestJS, migraciones, seguridad, testing, despliegue y UX quedan en la documentación mientras no exista un procedimiento repetitivo del proyecto que necesite una skill propia.
