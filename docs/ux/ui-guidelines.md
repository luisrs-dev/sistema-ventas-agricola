# UX móvil y guía visual

Usar una navegación persistente con Inicio, Registrar y Producción en teléfono. Incorporar el resto según permisos en Más. En escritorio mostrar menú lateral con Trabajadores, Productos y tarifas, Pagos, Reportes, Usuarios y Configuración. La entrada a captura también aparece en Inicio.

Propuesta visual con verde principal `#24593B`, fondo `#F6F8F4`, superficie blanca, texto `#1D2820`, alerta `#8C3615` y tipografía de sistema para evitar descarga inicial. Espaciado de 4, 8, 12, 16, 24 y 32 px. Botón primario para la acción de cada pantalla y objetivos táctiles de al menos 44 px. Campos con etiqueta persistente y error debajo. Selectores con búsqueda para trabajador y producto. Tablas en escritorio y tarjetas móviles con campos prioritarios. Diálogos con foco controlado para confirmación y reversión. Badges con texto y avisos accesibles para carga, vacío, error y éxito.

## Wireframes

```text
INICIO
[ Período ▾ ]   [ Registrar producción ]
[ Kilos ] [ Pendiente ] [ Pagado ]
Producción por producto
Actividad reciente

REGISTRAR PRODUCCIÓN
[ Fecha ▾ ]  [ Producto ▾ ]
[ Buscar trabajador            ]
[ Kilos                        ] kg
[ Ver observaciones             ]
Tarifa aplicada · monto estimado
[ Guardar y registrar otro      ]
Último registro guardado

PRODUCCIÓN / TRABAJADORES / PRODUCTOS
[ Buscar… ] [ Filtros ▾ ] [ Nuevo ]
Nombre · estado · resumen
Detalle > historial / tarifas / saldo
Acciones disponibles según permisos

PAGOS
[ Desde ] [ Hasta ] [ Trabajadores ▾ ]
[ Ver pendientes ]
☐ Trabajador · subtotal · ver registros
  ☐ Cosecha · cantidad · monto
[ Revisar selección ]
Desglose por trabajador · método · fecha efectiva
[ Confirmar pago ]

REPORTES
[ Tipo ▾ ] [ Período ] [ Filtros ▾ ]
Totales y detalle paginado
[ Exportar Excel ]

USUARIOS / CONFIGURACIÓN
Lista de usuarios · rol · estado
Formulario de empresa · vista previa del comprobante
```

Al guardar producción, conservar fecha y producto, limpiar kilos y enfocar el selector de trabajador. Aceptar coma decimal en la UI y normalizar al contrato. Ante desconexión conservar el formulario en pantalla y ofrecer reintento con la misma clave. Mostrar éxito solo tras respuesta confirmada. Para pagos, mostrar nombres, montos y cantidad de registros antes de confirmar. Mostrar folio, método, fecha y desglose en el comprobante.
