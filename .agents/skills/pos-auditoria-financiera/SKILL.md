---
name: pos-auditoria-financiera
description: Audita ventas, caja, abonos, apartados, reversos, comisiones, inventario, tasas y colas offline; detecta pérdida, duplicidad o incoherencia monetaria y de existencias.
---

# pos-auditoria-financiera

## Método
Usa $pos-contexto, identifica el alcance aprobado, la versión candidata y los ESC afectados; trabaja con datos sintéticos. Traza comprobante, identidad, caja de origen, moneda, tasa histórica, saldo, inventario, autorización, comisión, evento y marca de operación. Contrasta memoria, Firebase, Functions y reglas; prueba únicamente flujos vigentes/autorizados.
## Matriz de garantías (selecciona por impacto y documenta N/A)
| Área | Garantía y casos negativos |
| --- | --- |
| Cobros | Totales, equivalentes y vuelto coherentes con configuración y tasas; rechazo de importe inválido; no doble cobro por reintento o reentrega. |
| Apartados | Reserva íntegra, abono compuesto indivisible, saldo no negativo; conservación de historial y precio; dos abonos simultáneos, abono vs liquidación/cancelación, pago insuficiente o saldo cambiado. |
| Inventario y reversos | Cantidad por SKU exacta, sin stock negativo, cancelación/anulación única, rechazo íntegro si falta un producto, límites de escrituras y accesos de reglas. Prueba mínimo, máximo admitido y máximo+1. |
| Caja | Caja/UID/rol válidos, caja cerrada offline según política vigente, movimiento de caja y devolución reconciliados con comprobantes; compara saldos por moneda/medio. |
| Comisiones | Tramos, piso, descuento y atribución vigentes; exclusión de anuladas y liquidación no duplicada. Retención hasta pago íntegro aprobada para 2.5/2.6/fase 4 pero todavía no implementada; no imponerla al código actual. |
| Offline | ID, UID, proyecto, caja y tasas preservados al reiniciar, reconectar y reintentar; conflictos explícitos, proyección local distinta de confirmación; actualización/reversión con colas antiguas y nuevas. |
## Evidencia
Prueba invariantes antes/después en todos los documentos afectados y ausencia de escrituras parciales al rechazar. No basta comprobar un toast o un HTTP correcto. Diferencia emulador vs remoto aislado vs producción; límites documentados pueden diferir del emulador. Si falta regla comercial, registra decisión pendiente sin inventarla.
## Resultado
Hallazgo con severidad, archivo/línea, escenario reproducible, efecto económico, prueba y remedio mínimo. Distingue confirmado/hipótesis/no verificado. Una inconsistencia demostrada que cause pérdida, duplicidad o corrupción bloquea publicación; no adelantar funcionalidades futuras.
## Fuentes
Adaptación de [production-audit](https://github.com/affaan-m/ECC/blob/4adeee6732a12d1540f49a4d50a38ce8c97f9a53/skills/production-audit/SKILL.md), [pr-test-analyzer](https://github.com/affaan-m/ECC/blob/4adeee6732a12d1540f49a4d50a38ce8c97f9a53/agents/pr-test-analyzer.md) y [e2e-testing](https://github.com/affaan-m/ECC/blob/4adeee6732a12d1540f49a4d50a38ce8c97f9a53/skills/e2e-testing/SKILL.md).
