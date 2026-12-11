# Despliegue en el VPS

Desde la raíz del repositorio, ejecuta `pnpm deploy`. El comando empaqueta los archivos locales de la aplicación, incluidos los cambios sin commit y las migraciones nuevas. Sube el paquete por SSH al VPS de Ficlin y compila las imágenes allí. Para el VPS predeterminado, el repositorio contiene la clave pública verificada del servidor y el comando usa la identidad local `~/.ssh/agricultural_vps_ed25519` si existe. Usa `AGRICULTURAL_SSH_TARGET` para cambiar el destino o `AGRICULTURAL_SSH_IDENTITY` para elegir otra identidad SSH.

## Configuración inicial

En PowerShell, si `pnpm` no está disponible, ejecuta `npm.cmd run deploy` desde la raíz del repositorio. Ambos comandos usan el mismo script.

1. En el VPS, comprueba que Docker y Docker Compose estén disponibles y que el puerto local 8088 esté libre. El proyecto Compose se llama `sistema-ventas-agricola-prod` y conserva MySQL en su propio volumen. Configura `AGRICULTURAL_PORT` si necesitas otro puerto.
2. Crea `/opt/sistema-ventas-agricola` y un archivo `/opt/sistema-ventas-agricola/.env` con permisos `0600`. Usa valores distintos generados con `openssl rand -hex 32` para cada contraseña y para el secreto JWT. Las contraseñas hexadecimales se pueden usar directamente en la URL de MySQL.

   ```dotenv
   AUTH_ORIGIN=https://controlcosecha.cl
   AUTH_JWT_SECRET=<secreto JWT>
   MYSQL_PASSWORD=<contraseña de la aplicación>
   MYSQL_ROOT_PASSWORD=<contraseña de administración MySQL>
   AGRICULTURAL_PORT=8088
   ```

3. Usa el virtual host de `controlcosecha.cl` en el Nginx del servidor. El certificado de Let's Encrypt cubre el dominio principal y `www.controlcosecha.cl`. Para emitirlo en una instalación nueva, ejecuta `certbot certonly --nginx -d controlcosecha.cl -d www.controlcosecha.cl`. Configura HTTP y la variante `www` para redirigir a `https://controlcosecha.cl`. Usa ese mismo origen en `AUTH_ORIGIN` y el siguiente bloque en el virtual host HTTPS. Valida con `nginx -t` antes de recargar y comprueba que Nginx se recargue al renovar el certificado.

   ```nginx
   location / {
       proxy_pass http://127.0.0.1:8088;
       proxy_set_header Host $host;
       proxy_set_header X-Forwarded-Proto $scheme;
   }
   ```

4. Ejecuta `pnpm deploy` y comprueba `/api/v1/health/ready` a través del dominio HTTPS. Desde la consola del VPS, crea la primera cuenta con el siguiente comando, ingresando los valores en los prompts.

   ```bash
   cd /opt/sistema-ventas-agricola/current
   read -r -p 'Correo del administrador: ' BOOTSTRAP_ADMIN_EMAIL
   read -r -s -p 'Contraseña del administrador: ' BOOTSTRAP_ADMIN_PASSWORD
   printf '\n'
   export BOOTSTRAP_ADMIN_EMAIL BOOTSTRAP_ADMIN_PASSWORD
   RELEASE="$(basename "$(pwd -P)")" docker compose \
     --project-name sistema-ventas-agricola-prod \
     --env-file /opt/sistema-ventas-agricola/.env -f deploy/compose.yml \
     exec -e BOOTSTRAP_ADMIN_EMAIL -e BOOTSTRAP_ADMIN_PASSWORD backend \
     node apps/backend/dist/access/bootstrap-admin.js
   unset BOOTSTRAP_ADMIN_EMAIL BOOTSTRAP_ADMIN_PASSWORD
   ```

Cada publicación guarda una copia comprimida de MySQL en `/opt/sistema-ventas-agricola/backups` antes de aplicar las migraciones pendientes. La ruta `current` se actualiza después de comprobar el backend y el proxy. Si falla después de migrar, revisa la compatibilidad del esquema antes de volver a una versión anterior. Las copias y las imágenes de publicaciones anteriores se conservan en el VPS y requieren una política de retención.

## Operación prevista

Quedan previstas la rotación de logs y las alertas de errores, espacio, expiración de certificados y copias. El flujo actual aplica las migraciones con el usuario de la aplicación. La separación de permisos para migraciones y la construcción de imágenes en CI quedan pendientes.

Proponer respaldo diario consistente de MySQL y copia antes de migraciones, cifrados y fuera del VPS, con restauración de prueba en entorno separado. Confirmar retención, objetivo de pérdida de datos y tiempo de recuperación con el negocio. Incluir almacenamiento de comprobantes o logos si se introduce persistencia fuera de MySQL.
