# Despliegue propuesto

Docker Compose en VPS Linux con Nginx, frontend estático, backend y MySQL en volumen persistente. Publicar HTTPS con renovación automática; MySQL queda en red privada. Configurar health checks de proceso y disponibilidad, logs con rotación y alertas de errores, espacio, expiración de certificado y copias.

En Fase 1 agregar `.env.example` con valores ficticios y excluir `.env` de Git. Documentar configuración de conexión MySQL, JWT, orígenes, puerto y logs. CI construye imágenes trazables a una revisión y ejecuta pruebas. La publicación de imágenes y el despliegue se incorporan al flujo cuando haya autorización.

Secuencia prevista para un lanzamiento autorizado. Verificar copia y compatibilidad de migración, ejecutar migraciones con identidad separada, actualizar servicios y comprobar salud y flujos esenciales. Volver a la imagen anterior cuando sea compatible con el esquema. Frente a incompatibilidad, seguir el plan del cambio y coordinar una corrección o restauración, teniendo en cuenta cambios posteriores a la copia.

Proponer respaldo diario consistente de MySQL y copia antes de migraciones, cifrados y fuera del VPS, con restauración de prueba en entorno separado. Confirmar retención, objetivo de pérdida de datos y tiempo de recuperación con el negocio. Incluir almacenamiento de comprobantes o logos si se introduce persistencia fuera de MySQL.
