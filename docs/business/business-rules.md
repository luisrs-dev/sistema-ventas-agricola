# Reglas de negocio

- **Tarifas.** Intervalos por producto `[validFrom, validTo)` en días civiles, sin solapamiento. Serializar cambios sobre la fila del producto. Conservar filas referenciadas e impedir cambios de valor sobre ellas. Para registrar producción debe haber exactamente una tarifa aplicable. Un cambio de fecha o producto en un registro pendiente vuelve a resolver la tarifa. Una corrección de cantidad conserva la tarifa capturada.
- **Producción.** Guardar fecha civil del trabajo y un instante de registro UTC por separado. Se proponen cantidades positivas con hasta tres decimales y tarifas positivas con hasta dos. El backend calcula con aritmética decimal, redondeo al peso por registro con mitad hacia arriba y suma los importes ya redondeados. Ejemplos propuestos, `125.500 × 100.00 = 12550` y `0.005 × 100.00 = 1`. Validar precisión y redondeo con el cliente.
- **Pendientes.** Registro vigente y sin asignación de pago activa. Los registros de fechas previas siguen disponibles. Permitir varias capturas idénticas si son pesajes genuinos. Usar una clave distinta por captura y reutilizarla al reintentar. Edición y anulación requieren versión esperada y permiso. Anular exige motivo. Proteger todos los registros pagados contra cambios.
- **Confirmación.** Selección explícita de IDs y versiones, agrupada por trabajador. Validar vigencia, período inclusivo, elegibilidad y método. Conservar en el pago un desglose inmutable y configurar folio único. Si cambió un registro o ya fue pagado, rechazar la operación completa y solicitar una nueva revisión. `amountPaid = calculatedTotal` para el MVP.
- **Reversión.** ADMIN, motivo obligatorio y fecha efectiva. Registrar reversión, eliminar las asignaciones activas y preservar el pago y su detalle en la misma transacción. La producción vuelve a estar disponible. Si hubo un desembolso real, el administrador debe conciliar su devolución o corrección antes de registrar la reversión. La aplicación registra hechos de pago, sin ejecutar transferencias.
- **Consultas.** Producción por fecha de cosecha. Desembolsos por fecha efectiva de pago y reversiones por su propia fecha efectiva, con importes brutos, reversados y netos identificables. Pendiente actual incluye cosechas antiguas. No inferir saldos históricos de los estados actuales.
- **Historial.** Desactivar trabajadores, productos y usuarios conserva sus vínculos. Un trabajador desactivado puede cobrar saldo previo. Corregir registros previos sigue sujeto a permisos y a la regla de pago.

```mermaid
flowchart TD
  A[Elegir fecha, producto y trabajador] --> B[Ingresar kilos y enviar]
  B --> C{Tarifa vigente y datos válidos}
  C -->|Sí| D[Guardar cosecha y tarifa aplicada]
  C -->|No| E[Mostrar motivo y conservar datos]
  D --> F[Mostrar monto y habilitar siguiente trabajador]
```

```mermaid
sequenceDiagram
  actor Admin
  participant API as NestJS
  participant DB as MySQL
  Admin->>API: Previsualizar selección
  API-->>Admin: Desglose y versiones
  Admin->>API: Confirmar con clave idempotente
  API->>DB: Bloquear filas, validar y recalcular
  alt Selección vigente
    API->>DB: Guardar pagos, detalle, asignaciones y auditoría
    DB-->>API: Confirmar transacción
    API-->>Admin: Folios y comprobantes
  else Selección cambió
    API->>DB: Revertir transacción
    API-->>Admin: Conflicto y nueva revisión
  end
```
