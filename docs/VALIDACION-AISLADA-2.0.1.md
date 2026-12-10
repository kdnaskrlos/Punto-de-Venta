# Validación aislada de 2.0.1 en Windows y Android

**Preparación local completada. Corte bloqueado por caja con estado obsoleto y validación física pendiente.** El ensayo requiere autorización del propietario para el SHA, el origen HTTPS privado y un proyecto Firebase de QA separado. Usa únicamente cuentas, cajas, clientes, productos e importes sintéticos. [PR #27](https://github.com/kdnaskrlos/Punto-de-Venta/pull/27) · [Auditoría](AUDITORIA-2.0.1-PR27.md)

## Preparación

1. Fija el SHA de revisión del PR y verifica su CI. En QA, registra proyecto, revisión del procesador `procesarVentaPos`, huella de las reglas activas y configuración de Auth. Confirma que la revisión admite solicitudes de reverso y que su disparador escucha el Firestore de QA. El proyecto debe tener prefijo `pos-qa-`. Detén el ensayo si aparece `punto-de-venta-comic-shop`, un origen oficial o una cuenta real.
2. Genera el paquete local de ambos modos con el [procedimiento de Cloud Shell](CLOUD-SHELL-QA-2.0.1.md). Guarda `manifiesto.json`, los SHA-256 y la configuración de interruptores. Identifica el artefacto como sintético o autorizado.
3. Una vez autorizado el ensayo, sirve los estados del paquete en turnos desde un mismo origen HTTPS privado y ruta `/Punto-de-Venta/`. Instala desde Chrome en Windows y Android con perfiles de QA. Registra sistema, versión de Chrome, versión del POS, huella activa y estado del service worker. Comprueba arranque con y sin red. Conserva datos, IndexedDB y colas durante toda la prueba.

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

## Paquete local y datos de prueba

El generador fija el SHA aprobado `275d715`, reutiliza `preparar-piloto.cjs` y verifica el proyecto de Auth, los dos interruptores, el HTML, la huella y las cachés de los tres estados. Los árboles de `base`, `apagados/candidata` y `activos/candidata` incluyen los tres prefijos versionados. Cada variante tiene su propio `index.html`, `sw.js` y caché. `backend-275d715.tar.gz` contiene Functions, lockfile y reglas del mismo SHA, y `manifiesto.json` registra sus SHA-256.

```sh
node scripts/preparar-validacion-201.cjs /ruta/nueva/paquete
node scripts/preparar-validacion-201.cjs /ruta/nueva/paquete-autorizado /ruta/config-publica-qa.json
```

La primera forma genera una muestra sin credenciales utilizables. La segunda se usa con el proyecto y app web autorizados. Las instrucciones de inventario, permisos, facturación y despliegue futuro están preparadas para Cloud Shell. [Cloud Shell de QA](CLOUD-SHELL-QA-2.0.1.md)

El archivo `inventario-qa.json` genera 18 SKU con una unidad y un precio de 11.000 COP. Usa `qa-201-win-*` en Windows y `qa-201-android-*` en Android. El sufijo corresponde al caso. Usa **A** como vendedora que crea y cierra la caja original, **B** como gestión que anula y dispone de caja alternativa y **C** como administración para reabrir la caja y observar. Crea las cuentas localmente en la interfaz del proyecto QA autorizado. Usa pines propios de QA y un cliente sintético de nombre «Cliente QA», sin compartir recibos ni enviar WhatsApp. Configura COP/USD en 4.000, pagos en efectivo COP y USD y vuelto de 2.000 COP. Mantén `sistema/estado.soloVentasProcesadas` apagado durante la prueba histórica.

Para importar el inventario sintético desde el origen privado, sirve `inventario-qa.json` como `/qa-inventario.json` y aplica el importador existente con permisos de administrador. Ejecuta este bloque desde la consola de la PWA de QA tras la autorización de escrituras. Revisa primero el proyecto esperado, los datos y la sesión activa.

```js
const proyectoQA = 'pos-qa-ID-autorizado'; // sustituir por el ID real de QA
const entrada = document.querySelector('script[src$="/js/principal.js"]').src;
const { firebaseConfig } = await import(new URL('../config.js', entrada));
const { ctx } = window.__pos;
if (!/^pos-qa-[a-z0-9-]+$/.test(proyectoQA) || firebaseConfig?.projectId !== proyectoQA ||
    ctx.almacen.esDemostracion || ctx.sesion?.rol !== 'admin') throw new Error('BLOQUEADO: proyecto o sesión de QA');
const { leerInventario, planImportacion } = await import(new URL('nucleo/importar.js', entrada));
const respuesta = await fetch('/qa-inventario.json', { cache: 'no-store' });
if (!respuesta.ok) throw new Error('Falta el inventario de QA');
const { productos, errores } = leerInventario(await respuesta.json());
if (errores.length || productos.length !== 18 || productos.some(p => !/^qa-201-(win|android)-/.test(p.sku))) {
  throw new Error('Inventario de prueba inesperado');
}
for (const { sku } of productos) {
  if (await ctx.almacen.verificarServidor('productos', sku)) throw new Error('Ya existe ' + sku);
}
const resultado = await ctx.almacen.aplicarImportacion(planImportacion(productos, {}, {}));
if (!resultado.ok) throw new Error('Siembra interrumpida. Revisa los lotes confirmados en QA.');
```

## Caja original en caché con estado obsoleto

Con B conectado, abre la venta de un SKU y lecturas de ambas cajas. Verifica el estado local de la caja original antes de cortar la red. Después del corte A cierra la original o C reabre la original, según el caso. Registra la lectura de servidor desde C y vuelve a leer la caja en B sin red para demostrar que conserva el estado anterior. Anula desde B, verifica que el servidor sigue intacto antes de reconectar y vuelve a conectar B. Repite el intento con el mismo comprobante una vez obtenido el resultado.

| Interruptores | Caché → servidor | Criterio y evidencia local |
| --- | --- | --- |
| Apagados | Cerrada → abierta | La original debe recibir el neto si está abierta al aplicarse el reverso. **FALLA** en `275d715`. El lote histórico confirma la venta y repone stock, pero registra 7.000 COP y 1 USD en la alternativa. Bloquea el corte. |
| Apagados | Abierta → cerrada | El lote histórico que apunta a una caja ya cerrada se rechaza íntegro. **PASA integridad** en el emulador. La espera optimista revierte con el error de sincronización del SDK. No tomarla como conflicto persistido ni como anulación confirmada. |
| Activos | Cerrada → abierta | Una marca y una reposición, con ambos medios en la original. **PASA** en el emulador. |
| Activos | Abierta → cerrada | Si la alternativa capturada sigue abierta, una marca y una reposición con ambos medios en esa caja. **PASA** en el emulador. |

Durante QA, conserva una venta por fila y dispositivo. La matriz automatizada incorpora ambos sentidos y no requiere dispositivos físicos. La aserción del caso que falla se conserva para acreditar una corrección posterior.

```sh
POS_QA_ESTADO_CAJA=1 FIRESTORE_EMULATOR_HOST=127.0.0.1:9849 \
  NODE_PATH=/ruta/dependencias-ci/node_modules node --test \
  --test-name-pattern 'estado de caja original cambia' pruebas/firebase/cobros.cjs
```

## Comprobación local de las lecturas

Para la venta de un SKU sin apartado, normaliza las lecturas del observador en dos JSON con el mismo `proyecto`, `ventaId` y `sku`. Incluye `venta` con `estado`, `cajaId`, `pagos`, `tasas` y `vuelto`. Incluye `existencia`, `reposiciones` y `eventosAnulacion` contados solo para esa venta. En `cajas.original` y `cajas.alternativa` copia `id`, `estado` y el arreglo completo `movimientos` de cada caja, o `[]` si aún no tiene movimientos. Añade `marca` y `conflicto` del servidor cuando correspondan. Conserva `ventaId` en los movimientos nuevos, `que`, `refId` y `estadoSync` en la marca y los vínculos del documento de conflicto. Toma la captura inicial antes de la anulación y la final al concluir la sincronización. Conserva además el ID de la solicitud y las lecturas de la cola local en el acta.

```sh
node scripts/comprobar-reverso-qa-201.cjs antes.json despues.json original
```

Usa `alternativa`, `conflicto` o `rechazo-directo` según el caso. El comprobador valida el neto fijo del ejemplo, estado de la venta, stock, contadores, cajas y marca. Para la liquidación desde apartado, coteja adicionalmente el historial y la devolución neta total incluyendo los abonos.
