# Gestión agrícola

Sistema para registrar cosechas por trabajador y producto, conservar la tarifa aplicada y controlar los pagos por producción de un negocio agrícola chileno.

El MVP cuenta con acceso, catálogos y registro de entregas hasta la Fase 4. Tras iniciar sesión, Administración y Supervisión pueden usar **Trabajadores** y **Entregas**. En **Productos**, Administración edita el catálogo y Supervisión puede consultarlo.

En **Productos**, Administración puede definir el precio sugerido por kilo de cada fruta o verdura. En **Entregas**, selecciona trabajador y producto, ingresa los kilos y confirma o ajusta el precio sugerido antes de guardar. Si se interrumpe la conexión, mantén abierta la página y usa **Reintentar guardado** para recuperar la confirmación de esa captura. Administración puede corregir o anular entregas pendientes mediante la API.

En **Pagos**, Administración selecciona al trabajador por nombre o apellido. **Entregas pendientes** muestra el saldo completo y permite registrar su pago. **Historial de pagos** muestra los pagos anteriores y el detalle de las entregas incluidas en cada uno.

## Desarrollo local

Requisitos del workspace. Node.js 24.15 o superior dentro de la línea 24, pnpm 12.23.0 y Docker Compose.

Desde la raíz, en PowerShell, ejecutar `Copy-Item .env.example .env` la primera vez.

```powershell
pnpm install --frozen-lockfile
docker compose up -d --wait mysql
pnpm db:migrate
pnpm dev
```

Angular queda en http://localhost:4200 y Swagger en http://127.0.0.1:3000/api/v1/docs. La API expone las rutas `/api/v1/health` y `/api/v1/health/ready`. La segunda comprueba acceso al esquema migrado de MySQL. Compose publica MySQL en el puerto local 3307.

Verificar con `pnpm lint`, `pnpm test`, `pnpm build` y `pnpm test:e2e`. La prueba de integración requiere MySQL con la migración aplicada.

Si estás usando la copia portátil de Node.js preparada en este equipo, puedes iniciar las aplicaciones desde la raíz sin cambiar el PATH permanente de Windows.

```powershell
$env:Path = "$PWD\.tools\node-v24.22.3-win-x64;$env:Path"
$env:npm_config_cache = "$PWD\.tools\npm-cache"
npm.cmd exec --yes --package=pnpm@12.23.0 -- pnpm dev
```

### Primera cuenta

En este equipo, con el backend ya compilado, abre PowerShell en la raíz del proyecto y ejecuta:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\create-local-admin.ps1
```

El script usa el Node.js portátil de `.tools` y pide el correo y la contraseña en la terminal. La política de ejecución indicada en el comando se aplica solo al proceso que ejecuta el script.

Después de aplicar las migraciones, crea la cuenta administradora inicial desde una terminal local. El comando solo permite crearla cuando la base aún no tiene usuarios. En PowerShell, con Node.js y pnpm disponibles en la terminal:

```powershell
$env:BOOTSTRAP_ADMIN_EMAIL = Read-Host 'Correo del administrador'
$password = Read-Host 'Contraseña de al menos 12 caracteres' -AsSecureString
try {
  $env:BOOTSTRAP_ADMIN_PASSWORD = [Net.NetworkCredential]::new('', $password).Password
  pnpm admin:create
} finally {
  Remove-Item Env:BOOTSTRAP_ADMIN_PASSWORD, Env:BOOTSTRAP_ADMIN_EMAIL -ErrorAction SilentlyContinue
  $password.Dispose()
}
```

Si usas Node.js portátil, ejecuta el comando de creación como `npm.cmd exec --yes --package=pnpm@12.23.0 -- pnpm admin:create` después de configurar Node.js y la caché como se indica arriba. Después entra a la aplicación y usa **Usuarios** para crear las demás cuentas.

| Tema | Documento |
|---|---|
| Alcance y preguntas para el cliente | [Requerimientos](docs/business/requirements.md) |
| Registro, cálculo y pagos | [Reglas de negocio](docs/business/business-rules.md) |
| Stack y organización | [Arquitectura](docs/architecture/architecture.md), [ADR](docs/adr/README.md) |
| Persistencia y contratos | [Modelo de datos](docs/database/data-model.md), [API](docs/api/api-design.md) |
| Pantallas y uso móvil | [Guía UX](docs/ux/ui-guidelines.md) |
| Entregas | [Plan](docs/roadmap/implementation-plan.md), [Backlog](docs/roadmap/backlog.md) |
| Calidad y operación | [Seguridad](docs/security/security-guidelines.md), [Pruebas](docs/testing/testing-strategy.md), [Despliegue con `pnpm deploy`](docs/deployment/deployment-guide.md) |
| Trabajo con Codex | [AGENTS.md](AGENTS.md) |
