# Mercado dinámico de cosechas — diseño pendiente

## Regla confirmada por el propietario

El precio de venta de las cosechas no será fijo. Variará según cuánto se haya vendido durante el día, siguiendo una regla de oferta y demanda.

Esta regla está confirmada a nivel de producto, pero su fórmula matemática todavía no está aprobada. Por eso no se debe activar la venta ni acreditar Moneda 3 hasta cerrar el diseño.

## Estado actual

- Cosechar agrega unidades al inventario.
- El lote conserva cultivo, cantidad y fecha de cosecha; no conserva precio.
- Cosechar no acredita Moneda 3.
- El endpoint de venta permanece deshabilitado y responde HTTP 503.
- No hay un precio fijo de referencia ni una tasa de variación implementados como economía definitiva.

## Propuesta técnica para evaluar (no aprobada)

1. **Contabilidad diaria:** registrar volumen efectivamente vendido por cultivo y día, usando el reloj del servidor.
2. **Separación de inventario y mercado:** la cosecha solo crea stock; el volumen de mercado aumenta únicamente cuando una venta válida se confirma.
3. **Precio transparente:** calcular el precio a partir de una referencia y del volumen vendido en el período. La relación exacta, la referencia y sus límites requieren aprobación.
4. **Límites de estabilidad:** evaluar un máximo de variación por actualización y límites inferior/superior para evitar saltos extremos.
5. **Cierre diario:** definir zona horaria, momento de cierre y tratamiento de ventas que coincidan con el cambio de día.
6. **Atomicidad:** descontar inventario, registrar volumen y acreditar Moneda 3 en una única transacción de base de datos.
7. **Auditoría:** guardar cultivo, cantidad, precio unitario aplicado, total acreditado, período de mercado y fecha de operación.
8. **Protección contra abuso:** validar cantidades y saldos en servidor, impedir doble ejecución/reintentos duplicados y detectar patrones coordinados de compraventa.

## Decisiones pendientes antes de programar la fórmula

- Si cada cultivo tendrá su propio mercado diario o si todos compartirán un mercado común.
- Qué volumen afecta el precio: ventas acumuladas del día, ritmo de ventas por intervalo u otra medida.
- Si el aumento de oferta reduce el precio, cómo influye la demanda y qué referencia se usa.
- Si el precio se actualiza en tiempo real o en intervalos.
- Qué límites diarios de variación se aceptan.
- Qué zona horaria define el día de mercado.

## Criterio de lanzamiento

No habilitar ventas reales ni emitir Moneda 3 por ventas hasta que la fórmula, sus límites y los casos de prueba hayan sido aprobados. Los valores de prueba no deben presentarse como promesas de rentabilidad ni como precio de mercado de un token.

## Peso de los productos y cuidado durante el crecimiento — regla confirmada

El mercado se basará en los kilos que produzca cada cultivo. El peso final de una cosecha no será necesariamente fijo: cada planta parte de un peso base (X) y el cuidado durante sus etapas de crecimiento puede aumentarlo.

En cada etapa de crecimiento habrá probabilidades de que ocurra alguno de estos incidentes:

- **Parcela seca:** el jugador debe regar.
- **Maleza:** el jugador debe podar/desmalezar.
- **Plaga:** el jugador debe aplicar herbicida.

Cuando el jugador realiza correctamente la acción de mantenimiento que corresponde al incidente, esa acción suma peso al producto. Por tanto, el peso total en kilos se determina a partir del peso base más los incrementos obtenidos durante el ciclo de crecimiento. Los kilos cosechados serán la cantidad física que podrá venderse; el mercado aplicará el precio vigente por kilo al procesar cada venta.

Todavía no están definidos y no deben inventarse: el peso base por cultivo, las probabilidades por etapa, si pueden ocurrir varios incidentes en una misma etapa, el peso añadido por cada acción, los plazos para atender un incidente, ni el tratamiento de incidentes no atendidos. Esta mecánica requiere implementación y pruebas; no debe confundirse con el mantenimiento simplificado que existe actualmente en el prototipo.


## Regla de mercado FRUIT confirmada — fórmula de peso y fondo común

Esta regla prevalece sobre las propuestas anteriores de precio fijo diario o precio calculado por volumen de ventas.

### Peso de mercado

Cada semilla/cultivo muestra una vista previa de **Unit Weight** (peso unitario) y **Est. Harvest Weight** (peso estimado de cosecha). El peso final depende del crecimiento y del cuidado de la planta. Solo el producto ya cosechado y que permanece en los inventarios contribuye a `currentMarketWeight`; los cultivos todavía plantados o creciendo no cuentan.

### Fórmula de liquidación

```
soldWeight = unitWeight * quantitySold
fruitReward = (soldWeight / currentMarketWeight) * unallocatedPool
```

La recompensa FRUIT es la participación proporcional del peso vendido sobre el peso total que cuenta para el mercado, multiplicada por el fondo FRUIT aún no asignado. El peso aumenta el denominador mientras el producto está en inventario y determina el peso de reclamación al vender.

### Ejemplo de semilla: Leek

- Unit Weight: 1.
- Est. Harvest Weight: 1.
- Una cosecha completa produce aproximadamente 1 unidad de producto y añade aproximadamente 1 unidad de peso de mercado una vez cosechada.

Estos valores son el ejemplo de Leek proporcionado por el propietario; no se aplican automáticamente a otros cultivos.

### Requisitos de implementación

- El servidor calcula la liquidación con peso e inventario autoritativos.
- Cada venta toma una instantánea consistente de `currentMarketWeight` y `unallocatedPool`.
- Cálculo, descuento de inventario, actualización del peso en mercado y asignación del fondo deben ser atómicos.
- Bloquear ventas concurrentes para impedir que varias operaciones reclamen dos veces la misma porción del fondo.
- Registrar cultivo, cantidad, peso unitario, `soldWeight`, denominador usado, fondo disponible usado, FRUIT asignado y fecha.
- No asignar más FRUIT del que queda en `unallocatedPool`; definir precisión y redondeo deterministas.
- Cosechar agrega producto y peso al inventario, pero no paga FRUIT. FRUIT se asigna al vender.

### Parámetros aún pendientes

No se han definido el tamaño y la financiación del `unallocatedPool`, la unidad y precisión del peso, el redondeo, el alcance del mercado (global o separado por cultivo), ni cómo se repone/libera nuevo fondo. No inventar esos valores ni activar pagos reales hasta acordarlos y probar la liquidación concurrente.


## Decisiones confirmadas sobre el fondo y el peso al vender

- Existe **un único fondo FRUIT compartido por todos los cultivos**; no hay fondos separados por cultivo.
- El fondo disponible tendrá una **cantidad diaria limitada**. La cantidad exacta y el mecanismo de recarga diaria quedan pendientes de definir.
- El producto vendido deja de contar en `currentMarketWeight` inmediatamente después de calcular su recompensa. Para cada venta, el denominador incluye el peso de todo el producto cosechado que permanece en inventarios justo antes de esa venta, incluido el producto que se está vendiendo.
- En una misma transacción atómica, el servidor captura el peso total previo y el fondo disponible, calcula `fruitReward`, descuenta esa recompensa del fondo, elimina el producto vendido del inventario y resta `soldWeight` del peso de mercado. Así el lote participa en su propia liquidación, pero no permanece en el denominador de ventas posteriores.
- Las ventas concurrentes deben serializarse o bloquear el estado compartido del mercado para que ninguna use un denominador o fondo obsoleto y no se asigne dos veces la misma reserva.
- Si el fondo diario se agota, no se puede acreditar una recompensa superior al saldo restante. La política para ventas sin fondo disponible (bloquear venta, permitir retirar el producto sin recompensa o esperar a la recarga) todavía debe definirse antes de activar ventas.
