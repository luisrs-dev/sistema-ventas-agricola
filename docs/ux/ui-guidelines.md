# UX móvil y guía visual

En escritorio, mostrar la navegación operativa en un menú lateral izquierdo y mantener Mi cuenta y Cerrar sesión en la barra superior. En teléfono, reunir esas acciones en un panel lateral que se abre desde el botón Menú. Destacar Entregas como acción principal. Al iniciar o recuperar la sesión, abrir Registrar entrega para Administración y Supervisión, y Mi cuenta para Consulta.

Propuesta visual con verde principal `#24593B`, fondo `#F6F8F4`, superficie blanca, texto `#1D2820`, alerta `#8C3615` y tipografía de sistema para evitar descarga inicial. Espaciado de 4, 8, 12, 16, 24 y 32 px. Botón primario para la acción de cada pantalla y objetivos táctiles de al menos 44 px. Campos con etiqueta persistente y error debajo. Selectores con búsqueda para trabajador y producto. Tablas en escritorio y tarjetas móviles con campos prioritarios. Diálogos con foco controlado para confirmación de pago. Badges con texto y avisos accesibles para carga, vacío, error y éxito.

## Wireframes

La ficha del trabajador permite descargar su QR en PNG y enviarlo a WhatsApp mediante el menú de compartir del dispositivo. En Registrar entrega, el operador puede leer el QR con la cámara o desde una imagen, o buscar al trabajador por nombre. El QR contiene el identificador interno y la aplicación verifica la ficha con la sesión del operador. Después de seleccionarlo, el nombre se destaca sobre el formulario. Si ya hay producto y precio, el foco pasa a Kilos entregados.

```text
REGISTRAR ENTREGA
[ Trabajador · escribir o elegir ▾ ] [ Fruta o verdura · escribir o elegir ▾ ]
[ Kilos entregados              ] kg
[ Precio por kilo              ] CLP/kg
[ Importe estimado · kilos × precio por kilo ]
[ Fecha de entrega · Hoy ]
[ Observaciones (opcional)       ]
[ Guardar y registrar otro      ]
Último registro guardado

PRODUCCIÓN / TRABAJADORES / PRODUCTOS
[ Buscar… ] [ Filtros ▾ ] [ Nuevo ]
Nombre · estado · resumen
Ficha del trabajador
Acciones disponibles según permisos

PAGOS
[ Trabajador · escribir o elegir ▾ ]
[ Entregas pendientes ] [ Historial de pagos ]
Saldo pendiente · todas las entregas pendientes
Fecha · fruta o verdura · kilos · precio/kg · importe
Total a pagar · método · fecha efectiva
[ Pagar ]
Historial · cantidad de pagos
Fecha · folio · total · [ Ver detalle ]

REPORTES
[ Tipo ▾ ] [ Período ] [ Filtros ▾ ]
Totales y detalle paginado
[ Exportar Excel ]

USUARIOS / CONFIGURACIÓN
Lista de usuarios · rol · estado
Formulario de empresa · vista previa del comprobante
```

Al guardar producción, conservar fecha y producto, limpiar kilos y precio por kilo, y enfocar el selector de trabajador. Aceptar coma decimal en la UI y normalizar al contrato. Ante desconexión conservar el formulario en pantalla y ofrecer reintento con la misma clave. Mostrar éxito solo tras respuesta confirmada. Antes de pagar, mostrar todas las entregas pendientes del trabajador, la cantidad de registros y el total. Mostrar folio, método, fecha y desglose en el comprobante.
