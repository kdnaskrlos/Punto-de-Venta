# Preparación de Firebase QA para 2.0.1

El paquete local fija el candidato `275d71523c1a4a49e1db48ec99eff6e9f6816f9a`. La ejecución 48659171017 acredita ese SHA. La caja con estado obsoleto bloquea la aceptación del corte con los interruptores apagados. Las instrucciones siguientes quedan preparadas para un proyecto de QA autorizado. [CI](https://github.com/kdnaskrlos/Punto-de-Venta/actions/runs/48659171017) · [Matriz](VALIDACION-AISLADA-2.0.1.md)

## Recursos, permisos y costo

| Recurso | Alcance y permisos para autorizar |
| --- | --- |
| Proyecto y facturación | Un Firebase separado con ID `pos-qa-*`, propietario responsable y fecha de retirada. Crear proyecto requiere permiso en la organización o carpeta elegida. La persona que vincula facturación requiere permiso en el proyecto y en la cuenta autorizada. Functions gen 2 exige plan Blaze. |
| Datos y Auth | Firestore `(default)` Native en ubicación compatible con el disparador. Para un proyecto nuevo, `us-central1` simplifica la coincidencia de ubicación con el código. Firebase Auth por correo y contraseña, una app web de QA y un dominio HTTPS privado. Cuentas sintéticas de administración, vendedora y gestión. El observador necesita lectura en QA. Reservar las escrituras de preparación a una identidad autorizada. |
| APIs y agente de despliegue | Firebase, Firebase Rules, Firestore, Identity Toolkit, Service Usage, Cloud Functions, Cloud Run, Eventarc, Pub/Sub, Cloud Build, Artifact Registry y Cloud Storage para fuentes de despliegue. Verificar agentes administrados. Para el ejecutor, revisar Firebase Viewer, Service Usage Consumer, Firebase Rules Admin y Cloud Functions Admin en QA según la operación. Limitar Service Account User a las identidades de compilación y ejecución aprobadas. |
| Identidades de ejecución | El procesador necesita acceso de datos en ese Firestore, habitualmente Datastore User. La identidad del disparador requiere Eventarc Event Receiver y permiso de invocación de Cloud Run en el servicio correspondiente. Verificar permisos de compilación y almacenamiento según la configuración del proyecto. Usar sesión de Cloud Shell y credenciales administradas por IAM. El flujo WIF y los scripts de despliegue con destino oficial quedan fuera de QA. |
| Costos | Pueden cobrar operaciones y almacenamiento de Firestore, ejecuciones y reintentos de Functions, Cloud Build, Artifact Registry, Cloud Storage, Eventarc, Pub/Sub, tráfico y logs. Evaluar la estimación en la región aprobada, mantener cero instancias mínimas, limitar la matriz a las cuentas y SKU sintéticos y acordar retención. Una alerta de presupuesto avisa y requiere respuesta operativa. Revisar también el costo del origen HTTPS si aún no existe. [Precios de Firebase](https://firebase.google.com/pricing) · [Precios de Google Cloud](https://cloud.google.com/products/calculator) |

Pide autorización explícita para el ID de QA, responsable de facturación, techo de gasto acordado, ubicación, origen privado, SHA, componentes, identidad, ventana de prueba y escrituras sintéticas. Acordar por separado el retiro de recursos una vez conciliada la evidencia.

## Cloud Shell de solo lectura

Tras recibir el ID aprobado, el usuario autorizado puede ejecutar este bloque. Cada comando fija el proyecto. La ausencia de un componente en un proyecto nuevo se registra como pendiente de aprovisionamiento.

```bash
set -euo pipefail
read -r -p 'ID de Firebase QA autorizado: ' qa_pos
[[ "$qa_pos" =~ ^pos-qa-[a-z0-9-]{3,22}[a-z0-9]$ ]] || { printf '%s\n' 'BLOQUEADO: requiere pos-qa-*'; exit 1; }
gcloud projects describe "$qa_pos" --format='table(projectId,projectNumber,lifecycleState)'
gcloud billing projects describe "$qa_pos" --format='value(billingEnabled)'
gcloud services list --enabled --project "$qa_pos" --format='value(config.name)'
gcloud firestore databases describe --database='(default)' --project "$qa_pos" --format='table(name,locationId,type)'
gcloud functions list --project "$qa_pos"
gcloud eventarc triggers list --location=us-central1 --project "$qa_pos"
```

Comprueba en consola de Firebase que la app web y Auth pertenecen al mismo proyecto y que el dominio privado está autorizado. Para una Function ya instalada, coteja `gcloud functions describe procesarVentaPos --gen2 --region=us-central1 --project "$qa_pos"` con el manifiesto de despliegue. Verifica el evento Firestore de creación para `usuarios/{uid}/solicitudesVenta/{id}`, la base `(default)` y el destino Cloud Run del mismo proyecto. Conserva la revisión activa y huella de las reglas para reversión. Limita el acceso al acta y excluye tokens, PIN y claves privadas.

## Preparar y verificar el paquete en Cloud Shell

Usa un checkout del PR con historial y Node 24. Desde el checkout, con el JSON público de la app web QA fuera del repositorio, aplica el guard de proyecto anterior y verifica que el archivo corresponde al ID autorizado.

```bash
carpeta_pos=$(mktemp -d)
config_pos=/ruta/privada/config-publica-qa.json
jq -e --arg proyecto "$qa_pos" '.projectId == $proyecto and .authDomain == ($proyecto + ".firebaseapp.com")' "$config_pos"
node scripts/preparar-validacion-201.cjs "$carpeta_pos/paquete" "$config_pos"
cd "$carpeta_pos/paquete"
jq -er '.backend | "\(.sha256)  \(.archivo)"' manifiesto.json | sha256sum -c -
mkdir "$carpeta_pos/backend"
tar -xzf backend-275d715.tar.gz -C "$carpeta_pos/backend"
jq -er '.backend.reglasSha256 + "  firestore.rules"' manifiesto.json > "$carpeta_pos/backend/reglas.sha256"
(cd "$carpeta_pos/backend" && sha256sum -c reglas.sha256)
```

El paquete con `configuracionSintetica: true` sirve para verificar la generación y las huellas locales. Para instalar en Windows y Android, usa el paquete generado con la app web del proyecto autorizado y conserva todos los grafos en el mismo origen HTTPS privado.

## Acciones remotas sujetas a autorización

Una vez resuelto el bloqueo, revisa y fija el SHA corregido en el generador antes de construir un nuevo paquete. Con ese SHA autorizado y su manifiesto verificado, un operador de QA puede usar Firebase CLI 15.37.0, como en el workflow vigente. Verifica el proyecto inmediatamente antes de cada operación. Ejecuta cada componente por separado, con el archivo `firebase.ventas.json` del paquete y el ID QA explícito. Configura previamente el runtime y el disparador en su proyecto y región autorizados.

```bash
firebase --version
cd "$carpeta_pos/backend"
firebase deploy --config firebase.ventas.json --project "$qa_pos" --only functions:procesarVentaPos
firebase deploy --config firebase.ventas.json --project "$qa_pos" --only firestore:rules
```

Tras cada operación, repite el inventario de solo lectura. Registra revisión, huella, hora y cuenta de despliegue. Carga los datos sintéticos solo durante la ventana aprobada. Usa el origen privado acordado para servir los artefactos estáticos. La validación física y la reversión incluyen conciliación de colas antes de retirar el procesador o las reglas.
