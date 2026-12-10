// Prepara y comprueba los artefactos locales del candidato aprobado para QA.
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { huella, leerShell } = require('./preparar-publicacion.cjs');

const SHA = '275d71523c1a4a49e1db48ec99eff6e9f6816f9a';
const PROYECTO_QA = /^pos-qa-[a-z0-9-]{3,22}[a-z0-9]$/;
const DEMOSTRACION = { projectId: 'pos-qa-muestra-201', authDomain: 'pos-qa-muestra-201.firebaseapp.com',
  appId: 'muestra-sin-conexion', apiKey: 'muestra-sin-conexion' };
const versionable = /^(?:index\.html$|config\.js$|(?:js|css)\/)/;
const raiz = path.resolve(__dirname, '..');
const leerJson = archivo => JSON.parse(readFileSync(archivo, 'utf8'));

function configuracion(archivo) {
  const entrada = archivo ? leerJson(archivo) : DEMOSTRACION;
  const { projectId, authDomain, appId, apiKey } = entrada;
  assert.ok(typeof projectId === 'string' && PROYECTO_QA.test(projectId), 'BLOQUEADO: exige un ID separado pos-qa-*');
  assert.equal(authDomain, projectId + '.firebaseapp.com', 'BLOQUEADO: Auth debe pertenecer al proyecto QA');
  assert.ok([appId, apiKey].every(v => typeof v === 'string' && v.trim()), 'Faltan appId y apiKey públicos');
  // La prueba no usa Storage, Analytics ni otros proyectos.
  return { projectId, authDomain, appId, apiKey };
}

function comprobarSitio(sitio, config, publicacion) {
  const leer = ruta => readFileSync(path.join(sitio, ruta));
  const worker = leer('sw.js').toString();
  const metadatos = JSON.parse(worker.match(/^const PUBLICACION = (.+);$/m)[1]);
  assert.deepEqual(metadatos, {
    prefijo: publicacion.prefijo, cache: publicacion.cache, huella: publicacion.huella,
  });
  assert.equal(huella(leerShell(worker), ruta => leer(versionable.test(ruta) ? publicacion.prefijo + ruta : ruta)), publicacion.huella);
  assert.deepEqual(leer('index.html'), leer(publicacion.prefijo + 'index.html'));
  for (const archivo of ['config.js', publicacion.prefijo + 'config.js']) {
    const exportada = leer(archivo).toString().match(/^export const firebaseConfig = (.+);\n$/);
    assert.deepEqual(JSON.parse(exportada[1]), config);
  }
}

function inventarioSintetico(fuente) {
  const { app, v, head } = leerJson(path.join(fuente, 'pruebas/nucleo/ejemplos/inventario.json'));
  const casos = ['sin-cache-original', 'sin-cache-alternativa', 'sin-cache-conflicto', 'apagados-reapertura',
    'apagados-cierre', 'activos-reapertura', 'activos-cierre', 'apartado', 'transicion'];
  const rows = [];
  for (const equipo of ['win', 'android']) {
    for (const caso of casos) {
      const sku = 'qa-201-' + equipo + '-' + caso;
      const prenda = { sku, nombre: 'Franela QA ' + caso, tipo: 'Franela', tela: 'Algodon',
        color: 'Blanco', talla: 'M', genero: 'Unisex', marca: 'QA', modelo: equipo + '-' + caso,
        costo: '3000', precio1: '11000', precio2: '11000', precio3: '11000', precio4: '11000',
        precio5: '11000', separado: false, existencia: '1', minimo: '0' };
      rows.push(head.map(campo => prenda[campo] ?? ''));
    }
  }
  return { app, v, at: new Date().toISOString(), head, rows };
}

// Conserva cada prefijo para que las pestañas y workers anteriores puedan terminar su trabajo.
function conservarVersiones(sitios) {
  for (const destino of sitios) {
    for (const origen of sitios) {
      if (origen === destino) continue;
      cpSync(path.join(origen, 'versiones'), path.join(destino, 'versiones'), { recursive: true, force: false });
    }
  }
}

function preparar(salida, archivo) {
  const config = configuracion(archivo);
  mkdirSync(salida);
  const temporal = mkdtempSync(path.join(tmpdir(), 'pos-validacion-201-'));
  try {
    const fuente = path.join(temporal, 'fuente');
    execFileSync('git', ['clone', '--shared', '--no-checkout', '--quiet', raiz, fuente]);
    execFileSync('git', ['checkout', '--quiet', '--detach', SHA], { cwd: fuente });
    const inventario = { sha: SHA, proyecto: config.projectId, configuracionSintetica: !archivo, sitios: {} };
    for (const [nombre, activa] of [['apagados', false], ['activos', true]]) {
      const ajustes = { ...config, ventasAtomicas: activa, apartadosAtomicos: activa };
      const datos = path.join(temporal, nombre + '.json');
      const piloto = path.join(salida, nombre);
      writeFileSync(datos, JSON.stringify(ajustes));
      execFileSync(process.execPath, ['scripts/preparar-piloto.cjs', piloto, '--firebase-qa', datos], { cwd: fuente });
      const versiones = leerJson(path.join(piloto, 'versiones.json'));
      assert.equal(versiones.commit, SHA);
      assert.equal(versiones.proyectoQA, config.projectId);
      comprobarSitio(path.join(piloto, 'candidata/Punto-de-Venta'), ajustes, versiones.actual);
      comprobarSitio(path.join(piloto, 'base/Punto-de-Venta'), config, versiones.anterior);
      inventario.sitios[nombre] = versiones.actual;
      inventario.sitios.base = versiones.anterior;
    }
    assert.notEqual(inventario.sitios.apagados.cache, inventario.sitios.activos.cache);
    const sitios = ['apagados/base', 'apagados/candidata', 'activos/base', 'activos/candidata']
      .map(d => path.join(salida, d, 'Punto-de-Venta'));
    conservarVersiones(sitios);
    for (const sitio of sitios) {
      for (const { prefijo } of Object.values(inventario.sitios)) readFileSync(path.join(sitio, prefijo, 'index.html'));
    }
    const backend = path.join(salida, 'backend-275d715.tar.gz');
    execFileSync('git', ['archive', '--format=tar.gz', '-o', backend,
      SHA, 'firebase.ventas.json', 'firestore.rules', 'funciones'], { cwd: fuente });
    const sha256 = archivo => createHash('sha256').update(readFileSync(archivo)).digest('hex');
    inventario.backend = { archivo: path.basename(backend), sha256: sha256(backend),
      reglasSha256: sha256(path.join(fuente, 'firestore.rules')) };
    writeFileSync(path.join(salida, 'inventario-qa.json'), JSON.stringify(inventarioSintetico(fuente), null, 2) + '\n');
    writeFileSync(path.join(salida, 'manifiesto.json'), JSON.stringify(inventario, null, 2) + '\n');
    process.stdout.write(JSON.stringify(inventario, null, 2) + '\n');
  } finally {
    rmSync(temporal, { recursive: true, force: true });
  }
}

const [, , salida, archivo, ...resto] = process.argv;
if (!salida || resto.length) throw new Error('Uso: node scripts/preparar-validacion-201.cjs DIRECTORIO_NUEVO [CONFIG_PUBLICA_QA.json]');
preparar(path.resolve(salida), archivo);
