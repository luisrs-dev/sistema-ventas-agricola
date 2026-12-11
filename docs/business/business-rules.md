# Reglas de negocio

- **Tarifa por entrega.** Administración puede configurar un precio sugerido por kilo para cada producto. Al seleccionar el producto en una entrega nueva, el formulario propone ese valor o, si falta la configuración, el precio de la última entrega vigente. El operador puede editarlo y se guarda el valor confirmado junto con los kilos. Cambiar la sugerencia afecta las capturas futuras. Si se corrige solo la cantidad de una entrega pendiente, se conserva el precio capturado.
- **Permisos de captura.** Supervisión registra entregas del día civil en Santiago. Administración también puede registrar días anteriores, corregir fecha, kilos, precio u observaciones, o anular con motivo. Para corregir trabajador o producto, anular la entrega y registrar una nueva.
- **Producción.** Guardar fecha civil del trabajo y un instante de registro UTC por separado. Se proponen cantidades positivas con hasta tres decimales y tarifas positivas con hasta dos. El backend calcula con aritmética decimal, redondeo al peso por registro con mitad hacia arriba y suma los importes ya redondeados. Ejemplos propuestos, `125.500 × 100.00 = 12550` y `0.005 × 100.00 = 1`. Validar precisión y redondeo con el cliente.
- **Pendientes.** Registro vigente y sin asignación de pago. Los registros de fechas previas siguen disponibles. Permitir varias capturas idénticas si son pesajes genuinos. Usar una clave distinta por captura y reutilizarla al reintentar. Edición y anulación requieren versión esperada y permiso. Anular exige motivo. Proteger todos los registros pagados contra cambios.
- **Confirmación.** ADMIN revisa todas las entregas pendientes del trabajador, incluidas las antiguas, y confirma con **Pagar**. El backend comprueba que los IDs y versiones coinciden con la revisión y que el saldo sigue teniendo las mismas entregas. Si hubo una alta, edición, anulación u otro pago que cambie el saldo revisado, solicita una nueva revisión. Si coincide y hay entregas pendientes, registra un pago por la suma total y las vincula al pago en la misma transacción. El pago conserva folio y desglose inmutable. `amountPaid = calculatedTotal`.
- **Consultas.** Producción por fecha de cosecha. Desembolsos por fecha efectiva de pago. Pendiente actual incluye cosechas antiguas. No inferir saldos históricos de los estados actuales.
- **Historial.** Desactivar trabajadores, productos y usuarios conserva sus vínculos. La ficha muestra la cantidad de pagos, su fecha y total, y permite abrir las entregas incluidas en cada uno. Un trabajador desactivado puede cobrar saldo previo. Corregir registros previos sigue sujeto a permisos y a la regla de pago.

```mermaid
flowchart TD
  A[Elegir fecha, producto y trabajador] --> B[Ingresar kilos, confirmar tarifa y enviar]
  B --> C{Kilos y precio por kilo válidos}
  C -->|Sí| D[Guardar cosecha y tarifa aplicada]
  C -->|No| E[Mostrar motivo y conservar datos]
  D --> F[Mostrar monto y habilitar siguiente trabajador]
```

```mermaid
sequenceDiagram
  actor Admin
  participant API as NestJS
  participant DB as MySQL
  Admin->>API: Consultar saldo pendiente del trabajador
  API-->>Admin: Desglose y versiones
  Admin->>API: Confirmar con clave idempotente
  API->>DB: Bloquear trabajador y comprobar saldo completo
  alt Saldo revisado vigente
    API->>DB: Guardar pago, entregas vinculadas y auditoría
    DB-->>API: Confirmar transacción
    API-->>Admin: Pago y comprobante
  else Saldo cambió
    API->>DB: Revertir transacción
    API-->>Admin: Conflicto y nueva revisión
  end
```
