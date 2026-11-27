---
name: financial-integrity
description: Revisa cambios en tarifas de cosecha, cálculo CLP, elegibilidad, confirmación o reversión de pagos agrícolas. Úsala cuando un cambio pueda alterar importes, historial o asignaciones de producción.
---

# Integridad financiera

1. Lee `docs/business/business-rules.md` y la sección transaccional de `docs/database/data-model.md`. Identifica el dato histórico que debe conservarse y la operación concurrente que puede competir con el cambio.
2. Sigue el importe desde el DTO hasta la escritura y el reporte. Comprueba precisión decimal, instante o fecha civil correcta, momento de redondeo y valores copiados. Compara un caso con fracción de peso y uno con cambio de tarifa.
3. Para cada camino de escritura verifica autorización, adquisición de bloqueos en el mismo orden, relectura después del bloqueo y atomicidad de la auditoría. Comprueba que la restricción SQL evita dos asignaciones activas.
4. En MySQL real prueba confirmaciones simultáneas desde conexiones distintas, edición contra pago, reversión y nuevo pago. Cuando cambie idempotencia, prueba la misma clave con carga igual y distinta y simula una respuesta perdida.
5. Verifica el estado persistido, el desglose, los saldos y la auditoría. Registra qué invariantes quedaron cubiertas y qué pruebas quedaron pendientes. Si una regla de dinero cambia, documenta el impacto sobre registros existentes antes de dar el cambio por terminado.
