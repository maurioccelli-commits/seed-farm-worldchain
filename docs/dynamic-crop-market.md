# Mercado de cosechas — reglas confirmadas y pendientes

## Modelo confirmado

La venta de cosechas no usa un precio fijo por kilo ni una curva de precio basada en el volumen vendido. La liquidación distribuye proporcionalmente un fondo FRUIT común entre todos los cultivos, según el peso de producto cosechado que permanece en los inventarios.

### Peso de la cosecha

Cada cultivo tendrá un peso base. Durante las etapas de crecimiento pueden aparecer incidentes:
- Parcela seca: requiere agua.
- Maleza: requiere poda/desmalezado.
- Plaga: requiere herbicida.

Atender correctamente cada incidente suma peso al producto. El peso final deriva del peso base más los incrementos de cuidado. No están definidos todavía los pesos base, probabilidades, incrementos por acción, plazos ni consecuencias de incidentes no atendidos. Esta mecánica aún no está implementada en el prototipo, que conserva un mantenimiento simplificado.

La ficha de semilla mostrará **Unit Weight** y **Est. Harvest Weight**. Ejemplo proporcionado para Leek: Unit Weight = 1 y Est. Harvest Weight = 1. Es un ejemplo específico, no un valor general para otros cultivos.

### Qué integra el peso de mercado

- Solo el producto cosechado y aún guardado en los inventarios integra `currentMarketWeight`.
- Los cultivos plantados o en crecimiento no cuentan hasta ser cosechados.
- **El inventario cosechado que no se vende permanece computado en todos los días siguientes.** Al comenzar un nuevo fondo diario, el producto almacenado de días anteriores sigue formando parte de `currentMarketWeight` y participa en la distribución de ese nuevo fondo.
- Por tanto, el inventario antiguo no caduca ni sale automáticamente del denominador por el cambio de día. Solo deja de contar cuando se vende y se retira del inventario.

Esta decisión implica que acumular cosechas sin vender aumenta el peso total que compite por los fondos diarios y puede reducir la proporción correspondiente a cada peso vendido.

### Fórmula de liquidación

```
soldWeight = unitWeight * quantitySold
fruitReward = (soldWeight / currentMarketWeight) * unallocatedPool
```

El fondo es **único y compartido por todos los cultivos**. Tendrá una cantidad diaria limitada. La fórmula usa el peso total cosechado que sigue en inventarios justo antes de la venta, incluido el lote que se está vendiendo, y el saldo del fondo que todavía no fue asignado.

### Orden obligatorio de una venta

En una única transacción atómica, el servidor debe:

1. Bloquear/serializar el estado compartido del mercado y leer el inventario, `currentMarketWeight` y `unallocatedPool` vigentes.
2. Calcular `soldWeight` y `fruitReward` con esos valores previos a la venta.
3. Descontar la recompensa del fondo disponible.
4. Retirar del inventario la cantidad vendida y restar su peso de `currentMarketWeight`.
5. Registrar la operación y su auditoría.

Así, el producto participa en su propia liquidación, pero deja de contar inmediatamente para ventas posteriores. El inventario no vendido permanece en el denominador después del cambio de día.

Cada venta debe auditar cultivo, cantidad, peso unitario, `soldWeight`, `currentMarketWeight` utilizado, `unallocatedPool` utilizado, FRUIT asignado y fecha/hora. El servidor calcula todos los valores; no se aceptan cálculos del cliente. El redondeo debe ser determinista y nunca puede asignarse más FRUIT que el fondo disponible.

## Decisiones todavía pendientes

- Cantidad exacta del fondo diario.
- Origen/financiación del fondo y mecanismo de recarga.
- Hora y zona horaria exactas de cada reinicio diario.
- Política cuando el fondo se agota: bloquear la venta, permitir retirar producto sin recompensa o diferir la liquidación.
- Unidad, precisión y redondeo del peso y de FRUIT.
- Pesos base, probabilidades de incidentes, incrementos por cuidado y plazos de atención.
- Tratamiento de incidentes no atendidos.

## Estado técnico y condición de lanzamiento

La lógica de peso por incidentes y la liquidación proporcional del fondo aún requieren implementación y pruebas. El endpoint de venta permanece deshabilitado (HTTP 503); cosechar solo agrega producto al inventario y no acredita Moneda 3/FRUIT. No activar ventas ni pagos reales hasta resolver los parámetros pendientes y probar atomicidad, concurrencia, precisión y agotamiento del fondo. No presentar los valores temporales del prototipo como promesas de rentabilidad.
