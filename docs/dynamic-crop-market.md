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
