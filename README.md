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
$password = Read-Host 'Contraseña de al menos 5 caracteres' -AsSecureString
try {
  $env:BOOTSTRAP_ADMIN_PASSWORD = [Net.NetworkCredential]::new('', $password).Password
  pnpm admin:create
} finally {
  Remove-Item Env:BOOTSTRAP_ADMIN_PASSWORD, Env:BOOTSTRAP_ADMIN_EMAIL -ErrorAction SilentlyContinue
  $password.Dispose()
}
```

Si usas Node.js portátil, ejecuta el comando de creación como `npm.cmd exec --yes --package=pnpm@12.23.0 -- pnpm admin:create` después de configurar Node.js y la caché como se indica arriba. Después entra a la aplicación y usa **Usuarios** para crear las demás cuentas.

## Despliegue al VPS

### Publicar cambios desde Windows

En la terminal PowerShell de VS Code, abre la raíz de este repositorio, donde está `package.json`, y ejecuta:

```powershell
npm.cmd run deploy
```

Si tienes pnpm disponible, también puedes ejecutar `pnpm deploy`. En el equipo que publica necesitas Node.js, Git, OpenSSH (`ssh` y `scp`) y `tar` en el PATH. La compilación y el uso de Docker Compose ocurren en el VPS.

El comando publica el código que tienes en tu copia local, incluidas las modificaciones sin commit y las migraciones nuevas que Git no ignora. Puedes revisar lo que cambiaste con `git status --short` antes de publicar. El paquete incluye `apps/`, `deploy/` y los manifiestos y lockfile del workspace. Los archivos ocultos, como `.env`, se excluyen. Puedes publicar directamente desde tu terminal sin hacer `git push`.

Para revisar el paquete sin subirlo, ejecuta:

```powershell
npm.cmd run deploy -- --pack-only "$env:TEMP\controlcosecha-release.tar.gz"
tar -tf "$env:TEMP\controlcosecha-release.tar.gz"
```

### Qué ocurre en el VPS

1. El script sube el paquete por SSH y construye las imágenes del frontend y backend.
2. Comprueba que MySQL esté disponible y guarda un respaldo comprimido en `/opt/sistema-ventas-agricola/backups/` antes de aplicar las migraciones.
3. Actualiza los contenedores, comprueba la página y la API, y apunta `/opt/sistema-ventas-agricola/current` a la publicación verificada.

Cuando aparezca `Release … is ready`, abre la aplicación y comprueba que el endpoint de disponibilidad devuelva `{"status":"ok"}`. [Control Cosecha](https://controlcosecha.cl/) · [Estado de la API](https://controlcosecha.cl/api/v1/health/ready)

### Acceso y primera instalación

El destino predeterminado está definido en [scripts/deploy.mjs](scripts/deploy.mjs). El script verifica la clave pública del VPS con [deploy/known_hosts](deploy/known_hosts) y busca la identidad local `~/.ssh/agricultural_vps_ed25519`. Si publicas desde otro equipo, autoriza su clave pública en el VPS. Para elegir otra clave local o cambiar el destino, usa `AGRICULTURAL_SSH_IDENTITY` o `AGRICULTURAL_SSH_TARGET`, respectivamente. Para un destino alternativo, registra primero su clave verificada en el `known_hosts` de OpenSSH.

En el VPS, el proyecto Compose se llama `sistema-ventas-agricola-prod`. MySQL usa un volumen propio y el frontend escucha en `127.0.0.1:8088` por defecto. El Nginx del VPS sirve el dominio por HTTPS. Los secretos de producción se guardan en `/opt/sistema-ventas-agricola/.env` con permisos `0600`. La primera cuenta administradora se crea desde la consola del VPS una vez aplicadas las migraciones y solo cuando la base no tiene usuarios. La configuración de Docker, las variables de producción, el certificado y el comando para crear esa cuenta están en la [guía de despliegue](docs/deployment/deployment-guide.md).

### Si falla una publicación

- **PowerShell no reconoce `pnpm`.** Usa `npm.cmd run deploy`. Si tampoco encuentra `npm.cmd`, verifica que Node.js esté en el PATH de esa terminal.
- **SSH rechaza el acceso.** Comprueba que la clave pública de este equipo esté autorizada en el VPS. Si el error indica un cambio de huella del servidor, verifica la huella desde la consola del proveedor antes de actualizarla.
- **La carpeta `current` no existe.** Aún no hay una publicación que haya superado todas las comprobaciones. Revisa el error que muestra el comando de despliegue.
- **La aplicación o la API no responden después de publicar.** Desde la consola del VPS, revisa el estado de los contenedores y los logs de la versión señalada por `current`:

  ```bash
  cd /opt/sistema-ventas-agricola/current
  export RELEASE="$(basename "$(pwd -P)")"
  docker compose -p sistema-ventas-agricola-prod --env-file /opt/sistema-ventas-agricola/.env -f deploy/compose.yml ps
  docker compose -p sistema-ventas-agricola-prod --env-file /opt/sistema-ventas-agricola/.env -f deploy/compose.yml logs --tail=100 backend frontend mysql
  ```

El despliegue no revierte automáticamente los servicios si falla después de migrar. Antes de volver a una versión anterior, comprueba que sea compatible con el esquema vigente y revisa los respaldos disponibles. [Guía de operación del VPS](docs/deployment/deployment-guide.md)

## Documentación

| Tema | Documento |
|---|---|
| Alcance y preguntas para el cliente | [Requerimientos](docs/business/requirements.md) |
| Registro, cálculo y pagos | [Reglas de negocio](docs/business/business-rules.md) |
| Stack y organización | [Arquitectura](docs/architecture/architecture.md), [ADR](docs/adr/README.md) |
| Persistencia y contratos | [Modelo de datos](docs/database/data-model.md), [API](docs/api/api-design.md) |
| Pantallas y uso móvil | [Guía UX](docs/ux/ui-guidelines.md) |
| Entregas | [Plan](docs/roadmap/implementation-plan.md), [Backlog](docs/roadmap/backlog.md) |
| Calidad y operación | [Seguridad](docs/security/security-guidelines.md), [Pruebas](docs/testing/testing-strategy.md), [Guía de despliegue](docs/deployment/deployment-guide.md) |
| Trabajo con Codex | [AGENTS.md](AGENTS.md) |
