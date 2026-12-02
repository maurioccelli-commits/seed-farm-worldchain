# Modelo del mercado de cosechas

**Estado: la regla proporcional del fondo FRUIT está confirmada.** Las antiguas alternativas de precio por oferta/demanda y volumen diario quedan descartadas y este documento ya no las propone como modelos vigentes.

## Regla confirmada

Todos los cultivos comparten un único fondo FRUIT diario, de cantidad limitada. No hay un precio fijo por kilo ni fondos separados por cultivo.

```
soldWeight = unitWeight * quantitySold
fruitReward = (soldWeight / currentMarketWeight) * unallocatedPool
```

`currentMarketWeight` es el peso total del producto cosechado que sigue guardado en todos los inventarios. Los cultivos en pie no cuentan hasta ser cosechados.

### Inventario que permanece de un día al siguiente

**Confirmado:** el producto cosechado que no se vende continúa integrando `currentMarketWeight` durante los días posteriores. Cuando se repone el fondo diario, ese inventario antiguo sigue participando en la distribución del nuevo fondo. No sale del denominador por el mero cambio de día; solo deja de contar cuando se vende y se retira del inventario.

Esto significa que conservar inventario aumenta el peso total que participa en los fondos diarios y puede diluir la participación proporcional de cada venta.

### Secuencia de venta

El servidor debe serializar las ventas y ejecutar en una transacción atómica:

1. Leer/bloquear inventario, peso total y fondo disponible.
2. Calcular la recompensa usando el denominador y el fondo anteriores a la venta.
3. Descontar la recompensa del fondo.
4. Retirar el producto vendido y su peso del inventario y del peso de mercado.
5. Guardar auditoría con todos los operandos y el resultado.

El lote vendido participa en su propia recompensa porque está incluido en el denominador previo a la venta; después se elimina del peso de mercado para las operaciones siguientes. El servidor es la autoridad de cálculo. Se requieren precisión y redondeo deterministas, protección contra reintentos duplicados y garantía de que nunca se asigne más que el saldo del fondo.

## Peso producido por el cultivo

Cada cultivo parte de un peso base. Durante las etapas pueden aparecer parcela seca (agua), maleza (poda/desmalezado) o plaga (herbicida). Atender correctamente cada incidente suma peso. El peso final es el peso base más los incrementos de cuidado.

La ficha de semilla mostrará Unit Weight y Est. Harvest Weight. Ejemplo de referencia para Leek: 1 y 1. No extrapolar ese valor a otros cultivos.

Aún faltan pesos base por cultivo, probabilidades de incidentes, incrementos por acción, plazos para atenderlos y consecuencias de no atenderlos. Esta mecánica todavía no está implementada completamente.

## Parámetros pendientes antes de activar ventas

- Cantidad del fondo diario, fuente de financiación y mecanismo de recarga.
- Hora y zona horaria del reinicio diario.
- Política cuando el fondo se agota.
- Unidad, precisión y reglas de redondeo.
- Parámetros de peso y cuidado de cada cultivo.

El endpoint de venta debe permanecer deshabilitado hasta implementar y probar la liquidación, la concurrencia, la precisión y el tratamiento del fondo agotado. Cosechar aumenta inventario y peso de mercado, pero no acredita FRUIT; FRUIT se asigna únicamente al vender.
