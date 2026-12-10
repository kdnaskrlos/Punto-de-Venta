# Bitácora del Punto de Venta Comic Shop

Entradas recientes primero. Mantén cada ronda en 3–5 líneas, con fecha, cambios, comprobaciones, bloqueos y próxima acción cuando corresponda. Si la bitácora supera 150 líneas, resume las rondas antiguas y conserva sus referencias a PR e incidencias. Registra las decisiones permanentes verificadas en [AGENTS.md](../AGENTS.md) y el panorama vigente en [ESTADO_ACTUAL.md](ESTADO_ACTUAL.md).

## 2026-12-10 — Preparación de la validación aislada de 2.0.1

- Generados los artefactos locales de ambos modos, el backend del SHA aprobado y 18 SKU sintéticos. Quedaron preparados el plan físico y el preflight de Cloud Shell. [Validación](VALIDACION-AISLADA-2.0.1.md)
- El emulador reprodujo la imputación a una caja alternativa al reabrir la original mientras el navegador estaba offline. La CI aprobada de partida corresponde a `275d715`. [Auditoría](AUDITORIA-2.0.1-PR27.md#preparación-de-corte-y-caja-en-caché-con-estado-obsoleto)
- Siguiente acción. Corregir y repetir la matriz dirigida antes de autorizar la prueba física y los recursos de QA. [Permisos y costos](CLOUD-SHELL-QA-2.0.1.md)

## 2026-12-10 — Selección de caja con caché incompleta

- RED reprodujo una devolución en la caja alternativa al faltar la original en caché. El adaptador ahora delega esa decisión al procesador y conserva el intento. [Auditoría](AUDITORIA-2.0.1-PR27.md#seguimiento-de-caja-original-fuera-de-caché)
- GREEN comprobó reposición única, importes por medio, reintento y rechazo íntegro. La [CI 48467556664](https://github.com/kdnaskrlos/Punto-de-Venta/actions/runs/48467556664) corresponde a la ronda anterior `f371255`.
- Siguiente acción. Ejecutar el ensayo autorizado de corte en Firebase aislado y en ambas PWA instaladas. [Procedimiento](VALIDACION-AISLADA-2.0.1.md)

## 2026-12-10 — Auditoría crítica del PR #27

- Se reprodujeron y corrigieron la pérdida de la ruta procesada al apagar interruptores y los avisos prematuros de reversos, caja, inventario y descuentos. [Auditoría](AUDITORIA-2.0.1-PR27.md)
- RED/GREEN documentado con datos sintéticos. Se verificaron saldos, caja, stock y colas en Firestore Emulator y se probaron los estados operativos en Chromium. La CI aprobada corresponde a `2431d82`. [CI](https://github.com/kdnaskrlos/Punto-de-Venta/actions/runs/48181690832)
- Siguiente acción. Ensayar el corte en Firebase aislado y PWA instaladas de Windows y Android con los interruptores apagados y la caja original ausente de la caché. [Estado](ESTADO_ACTUAL.md#fase-2--consolidación-del-núcleo)

## 2026-12-08 — Protocolo de calidad inspirado en ECC

- El propietario aprobó incorporar prácticas seleccionadas: seis skills nuevas, enrutamiento desde pos-contexto, auditoría por riesgo y verificación por evidencia. [Protocolo](PROTOCOLO-CALIDAD.md)
- Comprobación estructural de nombres, enlaces internos, archivos y límites; CI anterior del candidato aprobada. Sin pruebas funcionales nuevas por cambio documental; no se instaló ECC, modificó código ni desplegó.
- Siguiente acción: aplicar auditoría crítica al PR #27 y documentar resultados, sin adelantar etapas ni publicar.

## 2026-12-08 — Revisión técnica de 2.0.1

- Se comprobó el presupuesto de los reversos directos y se añadió reposición transaccional de hasta 248 SKU, con auditoría y la devolución de venta vigente. Se separó la activación de ventas y apartados y se conservó la conciliación de ambas colas. [PR #27](https://github.com/kdnaskrlos/Punto-de-Venta/pull/27)
- Verificación local con pruebas unitarias, Firestore Emulator y Chromium. Los reversos nuevos se prueban con 248 SKU, reintentos, sincronización y carreras entre abono, liquidación y cancelación. [Pruebas](../pruebas/firebase/cobros.cjs)
- El límite efectivo del lote legado y el corte en instalaciones reales siguen sin validar. Moneda, medio y caja del reintegro de apartados corresponden a 2.0.2. Siguiente acción. Revisar el candidato y su CI en el PR #27. [Estado](ESTADO_ACTUAL.md#fase-2--consolidación-del-núcleo)

## 2026-12-08 — Retención de comisiones por saldo pendiente

- El propietario aprobó registrar la retención hasta el pago íntegro de la prenda o pedido personalizado. Implementación futura en 2.5, crédito en 2.6 cuando corresponda y personalizados en fase 4. [Regla aprobada](REGLAS_COMERCIALES.md#retención-de-comisiones-hasta-el-pago-íntegro)
- Vinculados ESC-009/044/157 y plan maestro; unidad de liberación, atribución, reversos y excepciones pendientes. Verificación documental de anclas y alcance, sin pruebas funcionales por tratarse solo de documentación.
- Siguiente acción: continuar revisión técnica de 2.0.1 en PR #27, sin publicar ni alterar Firebase.

## 2026-11-27 — Ciclo de vida de Firebase Admin en las pruebas de 2.0.1

- La CI obtuvo 38/43 en Firestore Emulator. Se reprodujo el error en cuatro casos de apartados y en el cierre final después de que el caso de 64 SKU eliminara la app compartida. [CI anterior](https://github.com/kdnaskrlos/Punto-de-Venta/actions/runs/46091072291)
- El fixture de ventas se inicializa bajo demanda y se cierra al terminar la suite. Pasaron 5/5 casos dirigidos y 42/42 de la suite completa de Firestore Emulator en local. [Pruebas](../pruebas/firebase/cobros.cjs)
- GitHub Actions confirmó 175/175 unitarias, 42/42 de Firestore Emulator y la aprobación de Chromium y PWA para `c23f9e3`. [CI](https://github.com/kdnaskrlos/Punto-de-Venta/actions/runs/46098291774)
- Siguiente acción. Revisar el candidato en el PR #27. 2.0.2 sigue pendiente de autorización. [PR #27](https://github.com/kdnaskrlos/Punto-de-Venta/pull/27)

## 2026-11-27 — Candidato 2.0.1 · Abonos y liquidación de apartados

- El propietario aprobó el alcance de 2.0 y el reintegro íntegro en ropa normal. La retención por costos comprometidos en personalizados quedó para fase 4. ESC-004 incorpora reposiciones fragmentadas, con precio, vigencia y comisión pendientes. [Reglas](REGLAS_COMERCIALES.md) · [ESC-004](ESCENARIOS_COMERCIALES.md#esc-004)
- El candidato confirma cada abono compuesto en una sola transacción, conserva la cola offline y valida alta, liquidación, saldo, caja y pagos en servidor. Se probaron reintentos, concurrencia, autorización y datos históricos. [Procesador](../funciones/apartados.cjs)
- Validación local: 175 unitarias, 8 casos de emulador, 6 de apartados en Chromium y 7 comprobaciones PWA aprobados. Siguiente acción: revisar el PR #27. La política de moneda, medio y caja y la autorización de 2.0.2 siguen pendientes. [PR #27](https://github.com/kdnaskrlos/Punto-de-Venta/pull/27)

## 2026-11-27 — Alcance propuesto de Consolidación del núcleo

- Se contrastaron los casos operativos con el diagnóstico previo, las reglas, el código y la evidencia existente. La huella local coincide con la registrada para el ruleset. Se verificó el alcance documental.
- Se propusieron cuatro iteraciones de abonos, inventario y reversos, comisiones y cierre compatible de rutas. Se conservan los límites de la evidencia sobre operaciones reales. [Plan](PLAN_MAESTRO.md#bloque-20-consolidacion)
- Siguiente acción. Aprobar el alcance y el destino del abono confirmado al cancelar un apartado pendiente.

## 2026-11-27 — Diseño UI/UX transversal

- Se incorporó la definición del Design System tras 2.0 y antes de Clientes, su uso en fase 2 y la unificación visual de pantallas existentes en 2.11. [Plan](PLAN_MAESTRO.md#diseno-transversal)
- El protocolo prevé consultar `docs/DESIGN_SYSTEM.md` cuando exista y aprobar prototipos HTML independientes antes de trasladarlos al POS. Se verificaron los enlaces y la secuencia del plan.
- Siguiente acción. Acotar las brechas de 2.0 para preparar el hito de diseño.

## 2026-11-27 — Clasificación por bloque y mínimos de Clientes

- Se clasificaron los 180 escenarios con fase, bloque, dependencias, carácter bloqueante, riesgo de adelantarlo y evidencia reutilizada. Fase 1 sigue completada operativamente en v2.43.2. [Catálogo](ESCENARIOS_COMERCIALES.md#clasificación-y-seguimiento)
- 2.0 se acotó a brechas demostrables del núcleo vigente. Se contrastaron el guardado por medio de cada abono, las reglas de acceso y la clave actual de clientes. Se verificaron la cobertura documental y los enlaces. [Plan](PLAN_MAESTRO.md#bloque-20-consolidacion)
- Siguiente acción. Aprobar el alcance de acceso de ESC-107 y la identidad local de ESC-172 para abrir Clientes. Los alcances intersistemas siguen en fase 4. [Mínimos](PLAN_MAESTRO.md#minimos-entrada-clientes)

## 2026-11-27 — Cierre de fase 1 y catálogo de fase 2

- El propietario confirmó en Cloud Shell la retirada de `piloto-v243` el 27/11/2026. El POS oficial en GitHub Pages pasa a ser la única referencia operativa. [Estado](ESTADO_ACTUAL.md)
- Se incorporaron los 180 escenarios del adjunto, con íntegra conservación de orden, categorías y texto. La verificación documental confirmó los IDs originales, sin duplicados ni omisiones. [Catálogo](ESCENARIOS_COMERCIALES.md)
- `pos-contexto` y AGENTS.md incorporan el mantenimiento del catálogo, evidencia, trazabilidad y aprobaciones. El próximo ID es `ESC-181`. [Reglas](REGLAS_COMERCIALES.md)
- Siguiente acción. Validar el alcance propuesto del bloque 2.1 Clientes con el propietario. [Plan maestro](PLAN_MAESTRO.md#bloque-21-clientes)

## 2026-11-27 — v2.43.2 publicada en el POS oficial

- PR #21 integrado en `main` mediante `f1a5ad7`. GitHub Pages sirve v2.43.2 desde `60b21c4`, con ventas atómicas habilitadas y Service Worker con recuperación de caché. [PR](https://github.com/kdnaskrlos/Punto-de-Venta/pull/21) · [Publicación](https://github.com/kdnaskrlos/Punto-de-Venta/commit/60b21c4582ef9957a1362e324837d61deeeccae8)
- CI del PR aprobada. El propietario confirmó el respaldo de Firestore del 27/11/2026 y que las pruebas en producción son satisfactorias hasta el momento. [CI](https://github.com/kdnaskrlos/Punto-de-Venta/actions/runs/46075284193)
- Fase de pilotos cerrada. Queda únicamente retirar `piloto-v243` tras confirmar estabilidad del POS oficial y conciliar las operaciones locales del piloto. [Retirada](PUBLICACION-V2.43.2.md#retirar-el-piloto-existente)

## 2026-11-27 — Cierre de pilotos y corte supervisado del POS oficial

- El propietario cerró la fase de pilotos y decidió verificar la transición a v2.43.2 en el POS oficial, en PC y Android durante el corte.
- Se confirmó la CI de `55a66a6` y se verificó el paquete estático con ventas procesadas, huella vigente y recursos de v2.42 intactos. La publicación oficial sigue en v2.42. [CI](https://github.com/kdnaskrlos/Punto-de-Venta/actions/runs/46073890069)
- El procedimiento exige respaldo, colas conciliadas y fuente de Pages verificada. La retirada de `piloto-v243` queda condicionada a estabilidad y conciliación en su propio origen. [Publicación](PUBLICACION-V2.43.2.md)

## 2026-11-27 — Reparación de caché y transición desde v2.42

- El propietario observó el 503 oficial en PC y Android. En Android, el bypass de red y desregistrar solo el worker permitieron abrir el POS en el mismo perfil.
- Se reprodujo el 503 de v2.42 con la caché ausente. v2.43.2 verifica cada respuesta con SHA-256 y repara el conjunto con su misma publicación, sin recargas forzadas. [Worker](../sw.js) · [Prueba](../pruebas/pwa/actualizacion.cjs)
- Pasaron siete comprobaciones dirigidas en Chromium, incluida la recuperación offline posterior, la conservación de IndexedDB y el relevo desde el 503 antiguo. La huella fue regenerada y verificada.
- Siguiente acción. Comprobar la transición en PC y Android antes de autorizar el corte. La v2.42 continúa publicada. [Procedimiento](PUBLICACION-V2.43.2.md)

## 2026-11-27 — Preparación de la publicación definitiva v2.43.2

- El propietario aprobó PC y Android con cobros offline, cierre y reapertura, sincronización, inventario, caja y comisiones. GitHub confirmó la CI de `66928d9`. [CI](https://github.com/kdnaskrlos/Punto-de-Venta/actions/runs/46063452609)
- Se habilitaron las ventas procesadas en producción y se regeneró la huella. Se verificaron los puntos de entrada públicos de v2.42 y se prepararon la integración del PR #21, la precarga del grafo y la reversión. [Procedimiento](PUBLICACION-V2.43.2.md)
- La simulación local sobre un remoto Git de prueba verificó el bloqueo por fuente incorrecta, la cancelación, la precarga y la reversión con ambos grafos.
- Siguiente acción. Confirmar las colas operativas por terminal y cuenta, la fuente de Pages y un respaldo vigente antes de autorizar. La publicación sigue en v2.42.

## 2026-11-27 — Pruebas comerciales aprobadas y detalles v2.43.2

- El propietario confirmó las pruebas comerciales de la vendedora, sus comisiones y su caja, y verificó los resultados en el perfil administrativo.
- Las ventas anuladas conservan cobro, tasas y motivo, y muestran los movimientos de devolución y el saldo final cuando se pueden identificar. Comisiones abre cada venta con líneas, importes históricos y estado de liquidación. [Ventas](../js/vistas/ventas-rango.js) · [Comisiones](../js/vistas/reportes.js)
- Se actualizó la versión, la caché y la huella de la PWA. Pasaron 7 casos dirigidos en Chromium, con vista móvil simulada, y 5 comprobaciones de instalación y actualización PWA. [Ventas](../pruebas/e2e/detalle-venta.cjs) · [Comisiones](../pruebas/e2e/comisiones-demo.cjs) · [PWA](../pruebas/pwa/actualizacion.cjs)
- Siguiente acción. Actualizar solo el canal `piloto-v243` y comprobar los dos detalles en PC y Android. La publicación registrada sigue en v2.42.

## 2026-11-27 — Vuelto en el detalle histórico de ventas

- Se corrigió la visualización de total, pagos, vuelto, redondeo y neto usando los datos originales. Se conservó el estado de las ventas anuladas. [Vista](../js/vistas/ventas-rango.js)
- Se actualizaron la versión a v2.43.1, la caché y la huella PWA. Pasaron 174 unitarias y tres casos de Chromium en PC y móvil simulado. [Regresión](../pruebas/e2e/detalle-venta.cjs)
- Siguiente acción. Actualizar el canal temporal de Hosting y comprobar el detalle en PC y Android. La versión pública sigue en v2.42.

## 2026-11-27 — Piloto v2.43 activo y primeras pruebas en PC aprobadas

- Se desplegó el piloto v2.43 en Firebase Hosting. El enlace vence el 4 de diciembre de 2026. [Piloto](https://punto-de-venta-comic-shop--piloto-v243-n8egt6cf.web.app)
- El propietario confirmó autenticación, inventario, venta e historial en PC. Quedaban las pruebas comerciales, offline y Android. La v2.42 seguía publicada.

## 2026-11-26 — Verificación del backend, piloto y receptor CloudEvent

- Cloud Shell devolvió `POS_PROCESAMIENTO_VERIFICADO` para `a8b5330aeebdfa889d25d90debd96e2909506289`. Eventarc procesó automáticamente la venta de control y quedaron conciliadas `V-0006` y `V-0007` con pagos e inventario correctos, sin duplicados ni conflictos. [CI](https://github.com/kdnaskrlos/Punto-de-Venta/actions/runs/45918790033)
- Se generó el piloto v2.43 y se verificaron Firebase real, ventas procesadas y recursos PWA. Quedaba activar el canal HTTPS y probar en PC y Android. La v2.42 seguía publicada. [Generador](../scripts/preparar-piloto.cjs) · [Acceso al piloto](VALIDACION-FINAL-V243.md#piloto-funcional-en-pc-y-android)
- La ruta anterior dependía de la extracción de `params` y de la proyección a snapshot que hacía Firebase Functions. Se registró un manejador nativo de Functions Framework que obtiene el recurso Firestore directamente del cuerpo. El procesador financiero conserva sus transacciones. [Receptor](../funciones/index.cjs) · [Contrato de Google Cloud](https://docs.cloud.google.com/run/docs/triggering/trigger-functions-with-firestore-documents)
- Pasaron el caso dirigido en Firestore Emulator, la recepción HTTP de protobuf y JSON con un solo cobro y una simulación que bloquea la conciliación si falla la venta automática. El código candidato sigue pendiente de validación real. [Regresión](../pruebas/firebase/cestas-atomicas.cjs) Siguiente acción. Autorizar actualización exclusiva, una venta automática de 10.000 COP y la conciliación condicionada de los IDs sintéticos existentes. [Procedimiento](../scripts/validar-y-conciliar-pos-cloud-shell.py)

## 2026-11-26 — Revisión 00003, venta de control y entrega de Eventarc

- Cloud Shell devolvió `REVISION_VERIFICADA` en `procesarventapos-00003-joz` para el SHA `339649d7126faed6d8feb3f2e58246568630954c`. Pasó la CI de ese SHA. [CI](https://github.com/kdnaskrlos/Punto-de-Venta/actions/runs/45916546856) La solicitud `qa-v243-eventarc-20261126-0d59dccc` seguía pendiente con dos unidades intactas, sin marca, número ni movimientos. Se preparó `qa-v243-eventarc-20261127-31c2a83e` para Cloud Shell con lectura de `motivo` ante fallo. [Prueba](../scripts/verificar-eventarc-venta-v243-cloud-shell.cjs)
- Cloud Shell confirmó `V-0004` por recuperación directa. La segunda solicitud `qa-v243-eventarc-20261126-0d59dccc` llegó a `procesarventapos-00002-pas` a las `16:54:00.508707Z`, recibió HTTP 204 y quedó pendiente. RED reprodujo el rechazo con `namespace` vacío. GREEN admitió la base predeterminada y las variantes de ruta con validación del recurso, y conservó una sola venta, movimiento y número ante entregas repetidas en el emulador. El aviso registra un código sin datos de la solicitud. La cabecera real no consta en el aviso anterior. [SDK](https://github.com/firebase/firebase-functions/blob/v7.4.0/src/v2/providers/firestore.ts#L1026) · [Regresión](../pruebas/firebase/cestas-atomicas.cjs) Pasó la simulación de autorización y despliegue con manifiesto nuevo. Siguiente acción. Autorizar el PATCH exclusivo desde una sesión nueva y conservar la solicitud pendiente. [Procedimiento](../scripts/actualizar-funcion-v243-cloud-shell.py)

## 2026-11-26 — Revisión activa, recuperación directa y validación funcional

- Cloud Tasks devolvió `RECUPERACION_NO_VERIFICADA` y los registros posteriores a las 16:25 UTC quedaron vacíos. Se abandonó esa vía. La envoltura directa de `atenderVenta` del SHA `9339da4` pasó sintaxis y cuatro escenarios simulados. [Script](../scripts/recuperar-venta-v243-cloud-shell.py) · [CI](https://github.com/kdnaskrlos/Punto-de-Venta/actions/runs/45852855011)
- El propietario cerró la auditoría exhaustiva y priorizó un POS operativo, estable y seguro. Cloud Shell se detuvo ante diferencias en el snapshot antes del PATCH. Se simplificó el procedimiento existente. Reutiliza el manifiesto, limita el cambio a fuente y etiqueta SHA y concilia la venta original por ID. Las pruebas aprobadas del candidato siguen vigentes. [CI](https://github.com/kdnaskrlos/Punto-de-Venta/actions/runs/45852855011) Se comprobó con una simulación que un cambio de metadatos permite continuar y que la fuente anterior sirve para revertir. Siguiente acción. Autorizar el bloque simplificado y registrar el resultado real. [Script](../scripts/actualizar-funcion-v243-cloud-shell.py)

## 2026-11-26 — Entrega Firestore, reglas y conciliación de la primera venta

- Cloud Shell informó `PENDIENTE` para `qa-v243-20261126-79dcb917`, HTTP 500 y 12 respuestas 5xx. La traza cae al construir `usuarios/{uid}`. El SDK 7.4.0 calcula `params` desde la extensión `document`. La entrega real no tiene cabecera capturada ni error correlacionado con el ID. [SDK](https://github.com/firebase/firebase-functions/blob/v7.4.0/src/v2/providers/firestore.ts#L1026) RED reprodujo el error exacto con el wrapper del SDK y protobuf sin la extensión. GREEN validó origen y ruta, descartó eventos inválidos y recuperó la solicitud preexistente con una sola venta, movimiento, evento y número. [Disparador](../funciones/index.cjs) · [Regresión](../pruebas/firebase/cestas-atomicas.cjs) Pasaron 174 unitarias y 38 pruebas de Firestore Emulator con Node 22. La función permanece en el SHA desplegado. Siguiente acción. Revisar y autorizar el SHA candidato para verificar la recuperación de la solicitud original en Firebase real.
- Cloud Shell informó `REGLAS_V243_VERIFICADAS` en `punto-de-venta-comic-shop` para `8b7c6bda-e0f3-49d6-9888-e8ca445dfec6` del SHA autorizado `fa521e96c86e4052934ec9dcd080aceba06e7443`. El respaldo anterior se conservó en las pruebas simuladas. [Estado](ESTADO_ACTUAL.md#firebase-real-y-antecedentes-de-validación) · [CI de 8363353](https://github.com/kdnaskrlos/Punto-de-Venta/actions/runs/45707695177) Se probó una venta de un SKU y un pago COP en caja cerrada. El primer bloque agotó los 90 segundos sin observar marca y número juntos. El diagnóstico de solo lectura pasó ocho escenarios simulados, al igual que el piloto antes de su ejecución. [CI de 16f25ae](https://github.com/kdnaskrlos/Punto-de-Venta/actions/runs/45848393140) · [CI de 4efbe1d](https://github.com/kdnaskrlos/Punto-de-Venta/actions/runs/45851070342)

## 2026-11-25 — Preparación, reglas, compatibilidad y alta de la función

- Cloud Shell informó 11/12 casos aprobados. La transición histórica del apartado se detuvo en `existsAfter` antes de publicar. El mock del comprobante posterior al lote permite ejecutar ambas tandas y bloquear ante fallos. Pasaron seis simulaciones. Se conservaron la huella y el respaldo. Quedaba ejecutar el bloque corregido en Cloud Shell. [Script](../scripts/desplegar-reglas-v243-cloud-shell.py) El propietario confirmó cero fallos y pendientes, transporte Pub/Sub verificado y ruleset anterior identificado. Sigue pendiente una prueba activa de entrega de eventos. Autorizó solo `firestore.rules` de `fa521e96c86e4052934ec9dcd080aceba06e7443` en `punto-de-venta-comic-shop`. Se corroboró la huella y se prepararon respaldo, publicación y reversión. Pasaron seis simulaciones de v2.42 y se dio paso a Cloud Shell. [Script](../scripts/desplegar-reglas-v243-cloud-shell.py)
- El propietario informó fallos iniciales de IAM y Policy Troubleshooter. Se prepararon el alta por la API v2, la restauración de agentes y un preflight con IAM Credentials y `testIamPermissions`. Pasaron sintaxis y los escenarios simulados. [Script](../scripts/desplegar-funcion-v243-cloud-shell.sh) Se confirmó la revisión `procesarventapos-00001-mem` con 100 % del tráfico y el disparador `procesarventapos-790966` en `nam5`. El verificador se ajustó para reconocer `destination.cloudFunction` y permitir la ausencia de `conditions`. Pasaron siete casos simulados. El alcance era estructural y las reglas de `fa521e9` requerían autorización separada. [Verificador](../scripts/verificar-funcion-v243-cloud-shell.py) · [Eventarc](https://docs.cloud.google.com/eventarc/docs/reference/rest/v1/projects.locations.triggers)
- Firebase confirmó Firestore Native en `nam5` y Hosting existente. El precheck verificó administrador activo, ausencia de caja y cero ventas ejecutadas. Codex obtuvo HTTP 403 al consultar inicialmente las reglas y la identidad WIF quedó limitada a `main`; se preparó el despliegue separado para `fa521e9`. [Procedimiento](DESPLIEGUE-FIREBASE-WIF.md) · [Precheck](VALIDACION-FINAL-V243.md#firebase-remoto-existente) · [CI del SHA](https://github.com/kdnaskrlos/Punto-de-Venta/actions/runs/45687488832) · [CI de reglas](https://github.com/kdnaskrlos/Punto-de-Venta/actions/runs/45684703207) Se aprobaron en CI el núcleo, Chromium, Firestore Emulator y el piloto de `70ffba8`. El emulador cubrió la caja personal y cestas de hasta 248 SKU. La matriz real conserva IDs y requiere confirmación para las escrituras sintéticas. WIF intercambió la identidad y el fallo del respaldo omitió el despliegue. [PR #21](https://github.com/kdnaskrlos/Punto-de-Venta/pull/21) · [CI funcional](https://github.com/kdnaskrlos/Punto-de-Venta/actions/runs/45657887101) · [CI de caja](https://github.com/kdnaskrlos/Punto-de-Venta/actions/runs/45653138434) · [Matriz](../pruebas/firebase/remoto-cestas.cjs) · [Condiciones](VALIDACION-FINAL-V243.md#firebase-remoto-existente) Se estableció `pos-contexto` y se priorizó Firebase real con datos sintéticos. Se autorizó solo `procesarVentaPos` de `fa521e9`; el alta y preflight IAM se verificaron con sintaxis y APIs simuladas. [Protocolo](../AGENTS.md#flujo-permanente-chatgpt--codex) · [Fuentes](memoria/README.md) · [Autorización](https://github.com/kdnaskrlos/Punto-de-Venta/issues/22#issuecomment-7171546304) · [Script](../scripts/desplegar-funcion-v243-cloud-shell.sh) Las consultas v3 de Policy Troubleshooter devolvieron HTTP 403. El diagnóstico distinguió permisos propios del llamante y visibilidad de otros principales. Pasaron cinco escenarios simulados. [Diagnóstico](../scripts/diagnosticar-iam-funcion-v243.py) El reinicio de fábrica quedó pospuesto. Pedidos Personalizados mantiene su Firebase y las nuevas reglas comerciales requieren especificación. [Issue #26](https://github.com/kdnaskrlos/Punto-de-Venta/issues/26) · [Notas de Pedidos](superpowers/specs/2026-11-14-pedidos-en-pos-notas.md) · [Reglas por confirmar](ESTADO_ACTUAL.md#reglas-comerciales-por-confirmar)
