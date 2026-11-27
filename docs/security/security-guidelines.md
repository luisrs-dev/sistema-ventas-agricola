# Seguridad y privacidad

- Hash Argon2id con parámetros medidos en el entorno de producción. Errores de login genéricos, límites por IP y cuenta, y revocación de sesiones al desactivar usuarios, cambiar permisos o credenciales.
- JWT de acceso corto, en memoria del frontend, con firma, emisor, audiencia, expiración y sesión verificados. Refresh opaco en cookie `HttpOnly`, `Secure`, `SameSite=Strict` con alcance de ruta y hash en base de datos. Rotar en transacción y revocar familia ante reutilización. Coordinar renovaciones en pestañas para evitar reuso concurrente. Validar origen y exigir protección CSRF en acciones con cookie. Revocar la sesión en servidor al cerrar.
- Denegación por defecto y permisos comprobados por endpoint y servicio. Las operaciones financieras requieren ADMIN. Minimizar datos por rol en respuestas, comprobantes y exportaciones. Proteger o deshabilitar Swagger en producción.
- Validación de DTOs en servidor, consultas parametrizadas, escape contextual Angular, neutralización de fórmulas en exportaciones, Helmet y política CSP probada. En producción preferir mismo origen. En desarrollo permitir solo orígenes explícitos.
- Configurar secretos fuera de Git. Separar usuario MySQL de aplicación y de migraciones. Mantener MySQL en red privada, usar TLS público, y restringir acceso y cifrar respaldos.
- Separar auditoría de negocio y logs operacionales. Registrar acción, actor, entidad, instante, cambios permitidos y correlación. Excluir contraseñas, tokens y datos personales innecesarios. Acordar acceso y retención de registros y copias antes del piloto.
- CI ejecuta análisis de dependencias y pruebas de permisos. Validar el riesgo de fraude por captura retroactiva, reversión y exportaciones antes de habilitar pagos.
