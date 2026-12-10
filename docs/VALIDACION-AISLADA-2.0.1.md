# Validación aislada de 2.0.1 en Windows y Android

**Procedimiento preparado. Ejecución pendiente.** El ensayo requiere autorización del propietario para el SHA, el origen HTTPS privado y un proyecto Firebase de QA separado. Usa únicamente cuentas, cajas, clientes, productos e importes sintéticos. [PR #27](https://github.com/kdnaskrlos/Punto-de-Venta/pull/27) · [Auditoría](AUDITORIA-2.0.1-PR27.md)

## Preparación

1. Fija el SHA de revisión del PR y verifica su CI. En QA, registra proyecto, revisión del procesador `procesarVentaPos`, huella de las reglas activas y configuración de Auth. Confirma que la revisión admite solicitudes de reverso y que su disparador escucha el Firestore de QA. El proyecto debe tener prefijo `pos-qa-`. Detén el ensayo si aparece `punto-de-venta-comic-shop`, un origen oficial o una cuenta real.
2. Desde el checkout del SHA exacto genera localmente el artefacto con la configuración pública de QA. Usa `ventasAtomicas: false` y `apartadosAtomicos: false` para probar la ruta histórica de ventas pequeñas. Conserva `versiones.json`, la huella del shell, la configuración de los interruptores y el SHA de la base. Para la transición de interruptores genera un segundo artefacto del mismo SHA con ambos activos, en otro directorio.
3. Sirve los artefactos en turnos desde un mismo origen HTTPS privado y ruta `/Punto-de-Venta/`, conservando ambos árboles versionados. Instala desde Chrome en Windows y Android con perfiles de QA. Registra sistema, versión de Chrome, versión del POS, huella activa y estado del service worker. Comprueba arranque con y sin red. Conserva datos, IndexedDB y colas durante toda la prueba.

```sh
git rev-parse HEAD
node pruebas/pwa/huella.cjs
node scripts/preparar-piloto.cjs /ruta/nueva/pos-qa --firebase-qa /ruta/config-publica-qa.json
```

## Matriz de anulación sin caja original en caché

Repite cada caso en la **PWA instalada** de ambos sistemas. Usa una venta distinta por caso, de un SKU, con pago de 9.000 COP y 1 USD a 4.000 COP/USD y vuelto de 2.000 COP. La devolución neta esperada es **7.000 COP y 1 USD**, en sus medios originales. Para el control de apartados, usa una liquidación con abono previo y suma los pagos históricos de la reserva al neto que corresponda devolver.

1. Con la cuenta de gestión **B** en Reportes, carga su caja alternativa y la venta hecha por **A**. Para obtener un fallo de caché reproducible, crea la caja original y la venta de A desde un segundo cliente después de que B abra Reportes. Evita navegar por Inicio o Caja desde B y desconecta el dispositivo en cuanto aparezca la venta. El cierre automático también consulta cajas abiertas. Si la caja original ya se descargó, usa otra venta con otra caja de origen y repite la preparación sin borrar la persistencia.
2. Antes de anular, verifica desde la consola de la PWA de QA que `await window.__pos.ctx.almacen.obtener('cajas', idOriginalQA)` devuelve `null` con la red del dispositivo cortada. Comprueba que la venta y la caja alternativa sí están disponibles. Una sesión de observación separada lee en el servidor ambas cajas, venta, SKU y movimientos antes del intento. En Android puede usarse la inspección remota de Chrome para esta lectura local de QA. Conserva el corte de red del dispositivo aun cuando el observador siga conectado.
3. Desde el detalle de la venta en B, anula con un motivo sintético. El aviso debe indicar «Anulación pendiente de sincronización». Guarda el ID y sobre local `anulacion-procesada-v1` de B, con UID, proyecto, caja alternativa, fecha y motivo. Comprueba que venta, cajas y existencias siguen intactas antes de reconectar. Cierra completamente la PWA y vuelve a abrirla sin red. Repite el intento con otro motivo. El sobre debe conservar el ID y el motivo inicial y seguir siendo el único de ese reverso.
4. Con B aún desconectado, cierra la caja original desde la sesión A cuando el caso lo indique. Si hay que cerrar la caja personal de gestión, usa la preparación autorizada de QA y conserva coherentes el documento de caja y su puntero `cajaAbierta`. Ambos cierres deben conservar los movimientos previos. Reconecta B una vez verificado el estado en servidor. Registra la transición cuando el evento llegue al procesador de QA y coteja el resultado por ID, antes y después de recargar o reintentar. Correlaciona `solicitudesVenta/anular:<id>`, la marca `operacionesCobro/anular:<id>` y, si existe, `conflictoId`. Verifica además venta, dos cajas, SKU, movimientos y evento `venta.anulada` desde servidor.

| Estado del servidor al reconectar | Criterio de aprobación |
| --- | --- |
| Original abierta, alternativa abierta | Una salida de 7.000 COP y otra de 1 USD en la original. La alternativa conserva su saldo. Se confirma la anulación con el motivo inicial, una reposición del SKU, un evento y una marca. |
| Original cerrada, alternativa capturada y abierta | Mismos importes y efectos en la alternativa capturada. La original conserva sus movimientos. Cambiar de caja después de encolar no sustituye el ID capturado. |
| Original y alternativa cerradas | Conflicto de caja con el comprobante intacto. Venta vigente, mismo stock, cero devoluciones y cero eventos de anulación. El conflicto debe quedar disponible para gestión. |
| Botón repetido, recarga y dos clientes | Un intento por ID y un solo reverso aplicado a la venta. Una solicitud concurrente con otro ID recibe conflicto si la otra se confirma primero. El stock se repone una vez y los importes no se duplican. |

Compara el esperado por moneda y medio de ambas cajas con su posición anterior. Si pruebas una venta liquidada desde apartado, coteja además los abonos históricos y el vínculo de la venta. La marca terminal debe preceder al retiro del sobre local y una espera sin marca no acredita éxito.

## Cambio de versión y reversión

- Con el artefacto de opciones activas, conserva un reverso procesado pendiente y un borrador. Con el previo compatible, conserva además un cobro directo pendiente. Activa el candidato con opciones apagadas en el mismo perfil. Registra tipos de cola, UID, proyecto, IDs, cajas y resultado antes y después de reconectar. Verifica que cada sobre siga su protocolo y cada comprobante se retire tras confirmación o conflicto persistido. Usa registros sintéticos distintos para cada rama de la matriz.
- Ensaya la reversión de `index.html` y `sw.js` de QA juntos, tras conciliar las colas. Conserva los dos grafos y los datos locales. Mantén disponible un cliente compatible con los sobres nuevos y el procesador y las reglas que necesitan. Si queda una operación sin resolver, detén la retirada de esos componentes. Para instalaciones antiguas v2.35 aplica la migración supervisada y registra aparte los casos históricos 04 y 05. [Recuperación PWA](RECUPERACION-PWA.md) · [Migración supervisada](VALIDACION-FINAL-V243.md#puerta-de-migración-supervisada-desde-v235)

## Acta de aceptación

Por caso y dispositivo registra fecha, ejecutor, SHA, huella, proyecto, sistema, navegador, interruptores, caja original en caché o ausente, estado de ambas cajas en el servidor, ID de venta y de reverso, deltas de caja en cada medio, delta de inventario, evento, marca o conflicto y estado final de la cola. Adjunta lecturas antes y después sin credenciales. Marca **PASA**, **FALLA** o **NO VERIFICADA**. Una caja equivocada, un cobro duplicado, una escritura parcial, una cola indeterminada o la falta de uno de los dispositivos impide acreditar el corte. Guarda los datos de QA hasta conciliar la ejecución.
