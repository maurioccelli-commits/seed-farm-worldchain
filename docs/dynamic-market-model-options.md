# Modelos candidatos para el precio diario de las cosechas

**Estado: actualización de requisitos. La actualización del precio en el momento de cada venta está confirmada; la fórmula matemática sigue pendiente.**

## Objetivo confirmado

El valor que recibe el jugador por vender una cosecha debe ser variable y depender de cuánto se haya vendido durante el día. La regla debe reflejar oferta y demanda, ser comprensible, auditable y resistente a abusos.

La venta permanece deshabilitada y Moneda 3 no se acredita hasta aprobar una regla completa.

## Primero: qué significa «lo vendido en el día»

Hay que distinguir:
- **Oferta al mercado:** unidades que los jugadores ponen a la venta.
- **Demanda/ventas efectivas:** unidades que el mercado realmente compra.
- **Inventario disponible:** cosechas que los jugadores guardan y todavía no vendieron.

No conviene tratar todo lo cosechado o todo lo que está en inventario como una venta. Para medir la regla solicitada, el dato mínimo es el volumen de unidades efectivamente vendidas durante el período.

## Opción A — Precio del día siguiente según ventas del día anterior

- Todas las ventas del día usan un mismo precio.
- Al cierre se calcula el volumen vendido por cultivo.
- Ese volumen determina el precio del día siguiente.

**Ventajas:** fácil de entender, estable, auditable y sencillo de mostrar antes de vender.

**Desventajas:** la respuesta del precio tiene un día de retraso; no refleja cambios dentro del mismo día.

## Opción B — Precio variable en tiempo real según volumen acumulado

- Cada venta consulta el volumen ya vendido durante ese día.
- El precio aplicable a la nueva operación se ajusta según ese volumen.
- La venta se registra y el volumen diario se incrementa en la misma transacción.

**Ventajas:** reacciona durante el día y cada operación usa un precio conocido al confirmarse.

**Desventajas:** el precio puede cambiar entre dos ventas cercanas; requiere explicar el cálculo y evitar que dividir una venta en muchas operaciones cambie injustamente el resultado.

## Opción C — Precio por tramos de volumen diario

- El mercado define bandas de volumen.
- Al superar cada banda, cambia el precio para las ventas posteriores.
- Las bandas y sus valores se publican antes de operar.

**Ventajas:** muy transparente y fácil de auditar; limita cambios pequeños y constantes.

**Desventajas:** puede generar saltos justo al cruzar un umbral y los límites deben calibrarse con datos reales.

## Regla confirmada por el propietario

El precio cambia en el momento de cada venta. Puede ser 1 unidad ahora y 3 unidades cinco minutos después. No se espera al día siguiente ni se congela un precio para todo el día.

Por tanto, se descarta la opción A como mecanismo de actualización. La opción B es el enfoque seleccionado: el servidor calcula el precio vigente al procesar cada venta, registra ese precio y actualiza el mercado para las operaciones posteriores.

Sigue pendiente definir la fórmula que hace cambiar el precio. El ejemplo 1 → 3 ilustra que puede variar, pero no establece precios, porcentajes ni rentabilidad. Para que el fraccionamiento no permita manipular el resultado, habrá que definir si se aplica un precio unitario único a toda la cantidad de una operación o una curva de precio por unidades, y probar ambos casos.

## Fórmula: parámetros que no deben inventarse

Una fórmula de ejemplo podría partir de un precio de referencia y ajustarlo según el volumen acumulado respecto de un volumen de referencia. Antes de implementarla deben acordarse:

- Precio de referencia por cultivo.
- Volumen de referencia por cultivo.
- Sensibilidad del precio al volumen.
- Precio mínimo y máximo.
- Si existe un componente de demanda externa o si el único indicador será el volumen vendido por jugadores.
- Frecuencia de actualización y zona horaria de cierre.

No se proponen cifras porque todavía no hay datos de actividad ni economía aprobada. Cualquier ejemplo numérico futuro será identificado como simulación, no como precio prometido.

## Reglas de integridad necesarias

- El servidor calcula el precio; nunca se acepta un precio enviado por el cliente.
- Se descuenta inventario, se actualiza el volumen diario, se acredita Moneda 3 y se registra la operación en una única transacción.
- Los reintentos no pueden duplicar una venta.
- Se conserva el precio aplicado y el volumen de mercado usado para cada operación.
- Se registra el día de mercado con una zona horaria explícita.
- Las ventas propias entre cuentas relacionadas o patrones coordinados deben poder auditarse.
- Un cambio administrativo de parámetros debe quedar registrado y no modificar ventas pasadas.

## Decisiones necesarias para cerrar el diseño

1. ¿El mercado se calcula por separado para cada cultivo o se comparte entre todos?
2. ¿El volumen vendido por jugadores será el único factor o habrá demanda adicional del mercado?
3. ¿Qué zona horaria definirá el día de mercado?


Hasta resolverlas, el endpoint de venta debe seguir bloqueado.

## Peso de los productos y cuidado durante el crecimiento — regla confirmada

El mercado se basará en los kilos que produzca cada cultivo. El peso final de una cosecha no será necesariamente fijo: cada planta parte de un peso base (X) y el cuidado durante sus etapas de crecimiento puede aumentarlo.

En cada etapa de crecimiento habrá probabilidades de que ocurra alguno de estos incidentes:

- **Parcela seca:** el jugador debe regar.
- **Maleza:** el jugador debe podar/desmalezar.
- **Plaga:** el jugador debe aplicar herbicida.

Cuando el jugador realiza correctamente la acción de mantenimiento que corresponde al incidente, esa acción suma peso al producto. Por tanto, el peso total en kilos se determina a partir del peso base más los incrementos obtenidos durante el ciclo de crecimiento. Los kilos cosechados serán la cantidad física que podrá venderse; el mercado aplicará el precio vigente por kilo al procesar cada venta.

Todavía no están definidos y no deben inventarse: el peso base por cultivo, las probabilidades por etapa, si pueden ocurrir varios incidentes en una misma etapa, el peso añadido por cada acción, los plazos para atender un incidente, ni el tratamiento de incidentes no atendidos. Esta mecánica requiere implementación y pruebas; no debe confundirse con el mantenimiento simplificado que existe actualmente en el prototipo.


## Fórmula FRUIT confirmada por el propietario

La recompensa no es una tarifa fija por cultivo ni un precio fijo por kilo. Se reparte proporcionalmente desde el fondo todavía no asignado:

```
soldWeight = unitWeight * quantitySold
fruitReward = (soldWeight / currentMarketWeight) * unallocatedPool
```

Solo el producto cosechado que permanece en los inventarios cuenta para `currentMarketWeight`. Los cultivos en pie no cuentan hasta que se cosechan. El peso vendido define la participación del jugador y el peso total cosechado en inventarios define el denominador. Al vender, el servidor usa los valores vigentes de peso del mercado y fondo no asignado.

La ficha de semilla puede previsualizar Unit Weight y Est. Harvest Weight. Ejemplo proporcionado: **Leek**, Unit Weight 1 y Est. Harvest Weight 1; una cosecha completa produce aproximadamente 1 producto y añade aproximadamente 1 peso de mercado tras cosecharse. No generalizar esos valores a otros cultivos.

La fórmula queda confirmada, pero faltan decisiones técnicas y económicas: tamaño/financiación/reposición del fondo, alcance del mercado (global o por cultivo), unidad y precisión del peso, redondeo y tratamiento de ventas simultáneas. El servidor debe ejecutar el cálculo y la actualización de inventario/fondo en una transacción atómica, con bloqueo para evitar doble asignación. Cada operación debe auditar peso vendido, peso total usado, fondo usado y FRUIT asignado. Cosechar aumenta inventario y peso de mercado, pero no acredita FRUIT; la asignación ocurre al vender.

Hasta resolver los parámetros pendientes y probar concurrencia y redondeo, el endpoint de venta permanece deshabilitado.


## Decisiones confirmadas sobre el fondo y el peso al vender

- Existe **un único fondo FRUIT compartido por todos los cultivos**; no hay fondos separados por cultivo.
- El fondo disponible tendrá una **cantidad diaria limitada**. La cantidad exacta y el mecanismo de recarga diaria quedan pendientes de definir.
- El producto vendido deja de contar en `currentMarketWeight` inmediatamente después de calcular su recompensa. Para cada venta, el denominador incluye el peso de todo el producto cosechado que permanece en inventarios justo antes de esa venta, incluido el producto que se está vendiendo.
- En una misma transacción atómica, el servidor captura el peso total previo y el fondo disponible, calcula `fruitReward`, descuenta esa recompensa del fondo, elimina el producto vendido del inventario y resta `soldWeight` del peso de mercado. Así el lote participa en su propia liquidación, pero no permanece en el denominador de ventas posteriores.
- Las ventas concurrentes deben serializarse o bloquear el estado compartido del mercado para que ninguna use un denominador o fondo obsoleto y no se asigne dos veces la misma reserva.
- Si el fondo diario se agota, no se puede acreditar una recompensa superior al saldo restante. La política para ventas sin fondo disponible (bloquear venta, permitir retirar el producto sin recompensa o esperar a la recarga) todavía debe definirse antes de activar ventas.
