# Registro de reglas comerciales

Este registro enlaza los acuerdos vigentes con su fuente de aprobación, alcance y evidencia. El [catálogo de escenarios](ESCENARIOS_COMERCIALES.md) contiene criterios de planificación. Un escenario, un antecedente o una implementación existente requieren evidencia independiente para acreditar aprobación del propietario.

## Acuerdos con fuente de aprobación

| Regla y alcance registrado | Fuente de aprobación y referencia vigente | Escenarios relacionados |
| --- | --- | --- |
| Cinco tramos de volumen, con cálculo separado para los grupos acordados y tramo compartido para el mix. | [Memoria de decisiones de precios](memoria/DECISIONES.md#vigentes) · [Regla vigente y código](../AGENTS.md#reglas-comerciales-vigentes). | [ESC-001](ESCENARIOS_COMERCIALES.md#esc-001) |
| Nombre y teléfono para venta y apartado. Recibo por WhatsApp opcional. | [Acuerdo de clientes y recibo en la memoria de decisiones](memoria/DECISIONES.md#vigentes) · [Flujo de captura](../js/vistas/cliente.js). | [Bloque 2.1 Clientes](PLAN_MAESTRO.md#bloque-21-clientes) |
| Piso de comisión por grupo para la composición acordada y reducción de comisión del detal por descuento u oferta. La aprobación no fija una política general de fragmentación. | [Aprobación del bloque de auditoría](memoria/PENDIENTES.md#bloque-3-de-la-auditoría) · [Regla vigente](../AGENTS.md#reglas-comerciales-vigentes). | [ESC-002](ESCENARIOS_COMERCIALES.md#esc-002) · [ESC-003](ESCENARIOS_COMERCIALES.md#esc-003) |
| Vuelto mixto con USD físicos primero y COP después, billete mínimo y redondeo configurables. La disponibilidad de efectivo por moneda requiere criterio propio. | [Aprobación del bloque de auditoría](memoria/PENDIENTES.md#bloque-3-de-la-auditoría) · [Regla vigente](../AGENTS.md#reglas-comerciales-vigentes). | [ESC-007](ESCENARIOS_COMERCIALES.md#esc-007) · [ESC-068](ESCENARIOS_COMERCIALES.md#esc-068) |

Las demás reglas vigentes ya documentadas se consultan en [AGENTS.md](../AGENTS.md#reglas-comerciales-vigentes) y en la [memoria de decisiones](memoria/DECISIONES.md#vigentes). La [propuesta de fase 2](PLAN_MAESTRO.md) mantiene abiertas las decisiones nuevas. Para Pedidos, el [acuerdo histórico](superpowers/specs/2026-11-14-pedidos-en-pos-notas.md) documenta roles comunes, cobro por caja y migración única. Su alcance operativo requiere aprobación antes del corte.

## Decisiones aprobadas para los reversos

| Regla | Aprobación y alcance | Referencias |
| --- | --- | --- |
| Al cancelar un apartado de ropa normal se devuelve íntegramente el dinero abonado. | Propietario, 27/11/2026, aprobación expresa de la consolidación. Moneda, medio de pago y caja se definirán antes de implementar 2.0.2. | [ESC-063](ESCENARIOS_COMERCIALES.md#esc-063) · [Plan](PLAN_MAESTRO.md#bloque-20-consolidacion) |
| Al cancelar un pedido personalizado con tiempo, trabajo o materiales ya comprometidos, se podrá retener parte o todo el abono para recuperar esos costos conforme a las condiciones previamente acordadas. | Propietario, 27/11/2026. Alcance para fase 4. | [ESC-124](ESCENARIOS_COMERCIALES.md#esc-124) · [ESC-161](ESCENARIOS_COMERCIALES.md#esc-161) |

## Retención de comisiones hasta el pago íntegro

| Regla | Aprobación y alcance | Referencias |
| --- | --- | --- |
| La comisión del vendedor queda retenida y no disponible para liquidación hasta que el cliente termine de pagar la prenda o el pedido personalizado correspondiente. | Propietario, 08/12/2026, conversación de ChatGPT de reanudación del POS: «la comision del vendedor queda retenida hasta que el cliente termina de cancelar una prenda o pedido personalizado»; autorizó registrarla y definir su incorporación posteriormente. Regla futura aprobada, no implementada ni vigente en producción. Destino 2.5, aplicación a crédito en 2.6 cuando corresponda y personalizados en fase 4. | [ESC-009](ESCENARIOS_COMERCIALES.md#esc-009) · [ESC-044](ESCENARIOS_COMERCIALES.md#esc-044) · [ESC-157](ESCENARIOS_COMERCIALES.md#esc-157) |

Pendientes antes de implementar: liberación por prenda individual o pedido completo, atribución si distintas personas registran y cobran, cancelaciones, reintegros, comisiones ya pagadas, excepciones, permisos y vigencia temporal. No modifica base de cálculo, tramos ni piso actuales. No se autoriza implementación ni aplicación retroactiva.

## Cómo registrar decisiones

Cuando el propietario apruebe explícitamente una regla, registra la fecha, quién la aprobó, la fuente verificable, la vigencia, permisos, excepciones, escenarios vinculados y evidencia de implementación disponible. Si la aprobación cubre solo una parte, indica ese alcance. Si falta evidencia de aprobación, conserva la propuesta en el catálogo o el plan. Si una decisión se modifica, reemplaza o descarta, anota la fecha, motivo y enlace a la versión histórica y al acuerdo sucesor. Vincula aquí los acuerdos ya registrados en lugar de duplicarlos.
