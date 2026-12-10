// FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 NODE_PATH=/ruta/a/herramientas node --test pruebas/firebase/cobros.cjs
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { before, after, test } = require('node:test');

const host = process.env.FIRESTORE_EMULATOR_HOST;
if (!/^127\.0\.0\.1:[1-9]\d{0,4}$/.test(host || '')) throw new Error('BLOQUEADO: requiere Firestore Emulator en 127.0.0.1');
const { assertFails, initializeTestEnvironment } = require('@firebase/rules-unit-testing');
const { collection, doc, getDocsFromServer, getDocFromServer, increment, writeBatch, setDoc, updateDoc, deleteDoc, serverTimestamp, disableNetwork, enableNetwork, onSnapshot, query, where } = require('firebase/firestore');
const { ejecutar: ejecutarMatrizRemota } = require('./remoto-cestas.cjs');

const proyecto = 'demo-pos-bloque1';
const reglas = readFileSync(path.resolve(__dirname, '../../firestore.rules'), 'utf8');
const [direccion, puerto] = host.split(':');
const fecha = '2026-11-21T14:00:00.000Z';
let entorno;
before(async () => {
  entorno = await initializeTestEnvironment({ projectId: proyecto, firestore: { host: direccion, port: Number(puerto), rules: reglas } });
  console.log('Reglas cargadas SHA-256', createHash('sha256').update(reglas).digest('hex'));
});
let servicio;
const servicioVentas = () => servicio ||= require('./servicio-ventas.cjs');

after(async () => {
  try { await entorno?.cleanup(); }
  finally { await servicio?.cerrar(); }
});

async function preparar({ skus = [] } = {}) {
  await entorno.clearFirestore();
  await entorno.withSecurityRulesDisabled(async contexto => {
    const db = contexto.firestore();
    const lote = writeBatch(db);
    for (const [usuario, rol] of [['a', 'vendedora'], ['b', 'admin'], ['g', 'encargada']]) {
      lote.set(doc(db, 'usuarios', usuario), { uid: usuario, usuario, activo: true, rol });
      lote.set(doc(db, 'cajas', usuario), { id: usuario, uid: usuario, usuario, estado: 'abierta' });
    }
    for (const sku of ['ultimo', ...skus]) lote.set(doc(db, 'productos', sku), { existencia: 1, precios: [11000, 11000, 11000, 11000, 11000] });
    lote.set(doc(db, 'apartados', 'ap'), { usuario: 'a', estado: 'pendiente', total: 22000, saldo: 22000, abonos: [] });
    await lote.commit();
  });
}

function docCobro(db, usuario, que, id) {
  return doc(db, 'usuarios', usuario, 'operacionesCobro', que + ':' + id);
}
function marca(que, id) {
  return { que, refId: id, fecha, orden: 1, dispositivo: 'sintetico', estadoSync: 'confirmada_servidor' };
}
function mover(lote, db, usuario, { id, sku, cantidad, motivo, ref = null }) {
  lote.update(doc(db, 'productos', sku), { existencia: increment(cantidad), ultimoMov: id });
  lote.set(doc(db, 'movimientos', id), { id, usuario, sku, cantidad, motivo, ref, fecha });
}
function vender(db, usuario, id, conMarca = true, skus = ['ultimo']) {
  const b = writeBatch(db);
  if (conMarca) b.set(docCobro(db, usuario, 'venta', id), marca('venta', id));
  for (const sku of skus) mover(b, db, usuario, { id: id + '-' + sku, sku, cantidad: -1, motivo: 'venta', ref: id });
  b.set(doc(db, 'ventas', id), { id, usuario, uid: usuario, cajaId: usuario, estado: 'ok', numero: null, fecha, pagos: [{ monto: 22000, forma: 'efectivo-cop' }] });
  return b.commit();
}
function esperarLocal(ref) {
  return new Promise((resolve, reject) => {
    const parar = onSnapshot(ref, { includeMetadataChanges: true }, s => {
      if (s.exists() && s.metadata.hasPendingWrites) { parar(); resolve(s.data()); }
    }, reject);
  });
}

test('dos clientes offline cobran el último SKU; el segundo lote se rechaza también para administrador', { timeout: 30000 }, async () => {
  await preparar();
  const a = entorno.authenticatedContext('a').firestore();
  const b = entorno.authenticatedContext('b').firestore();
  const producto = doc(a, 'productos', 'ultimo');
  await Promise.all([getDocFromServer(producto), getDocFromServer(doc(b, 'productos', 'ultimo'))]);
  await Promise.all([disableNetwork(a), disableNetwork(b)]);
  const localA = esperarLocal(doc(a, 'ventas', 'va')), localB = esperarLocal(doc(b, 'ventas', 'vb'));
  const confirmarA = vender(a, 'a', 'va'), resultadoB = assertFails(vender(b, 'b', 'vb'));
  assert.equal((await localA).pagos[0].monto, 22000);
  assert.equal((await localB).pagos[0].monto, 22000);
  await enableNetwork(a);
  await confirmarA;
  await enableNetwork(b);
  await resultadoB;
  assert.equal((await getDocFromServer(producto)).data().existencia, 0);
  assert.equal((await getDocFromServer(doc(a, 'ventas', 'va'))).data().cajaId, 'a');
  assert.equal((await getDocFromServer(doc(b, 'ventas', 'vb'))).exists(), false);
  assert.equal((await getDocFromServer(docCobro(b, 'b', 'venta', 'vb'))).exists(), false);
});

test('las reglas protegen también el lote anterior sin marca y rechazan duplicar un abono marcado', { timeout: 30000 }, async () => {
  await preparar();
  const a = entorno.authenticatedContext('a').firestore(), b = entorno.authenticatedContext('b').firestore();
  await vender(a, 'a', 'v1', false);
  await assertFails(vender(b, 'b', 'v2', false));
  const abonar = async () => {
    const lote = writeBatch(a);
    lote.set(docCobro(a, 'a', 'abono', 'p1'), { ...marca('abono', 'p1'), apartadoId: 'ap' });
    lote.update(doc(a, 'apartados', 'ap'), { abonos: [{ id: 'p1', equivalenteCop: 5000 }], saldo: increment(-5000), ultimoAbono: 'abono:p1' });
    await lote.commit();
  };
  await abonar();
  await assertFails(abonar());
  assert.equal((await getDocFromServer(doc(a, 'apartados', 'ap'))).data().saldo, 17000);
  await assertFails(setDoc(docCobro(a, 'b', 'abono', 'otro'), marca('abono', 'otro')));
});

test('vendedora y encargada no pueden ajustar existencias y el lote se revierte completo', { timeout: 30000 }, async () => {
  await preparar();
  const vendedora = entorno.authenticatedContext('a').firestore();
  const encargada = entorno.authenticatedContext('g').firestore();
  const admin = entorno.authenticatedContext('b').firestore();
  for (const [usuario, db] of [['a', vendedora], ['g', encargada]]) {
    const lote = writeBatch(db), id = 'ajuste-' + usuario;
    mover(lote, db, usuario, { id, sku: 'ultimo', cantidad: -2, motivo: 'ajuste' });
    await assertFails(lote.commit());
    assert.equal((await getDocFromServer(doc(db, 'productos', 'ultimo'))).data().existencia, 1);
    assert.equal((await getDocFromServer(doc(admin, 'movimientos', id))).exists(), false);
  }
});

test('rechaza tipos y motivos inválidos y comprueba permisos en el movimiento y en el producto', { timeout: 30000 }, async () => {
  await preparar();
  const vendedora = entorno.authenticatedContext('a').firestore();
  const admin = entorno.authenticatedContext('b').firestore();
  const movimiento = { usuario: 'a', sku: 'ultimo', cantidad: -1, motivo: 'venta', ref: 'sin-venta', fecha };
  for (const datos of [{ cantidad: -0.5 }, { motivo: 'desconocido' }, { motivo: 'venta', cantidad: 1 },
    { motivo: 'cancelación', cantidad: 1 }, { motivo: 'importación', ref: null }, { motivo: 'sincronización', ref: null },
    { motivo: 'ajuste', ref: null }, { ref: '' }]) {
    await assertFails(setDoc(doc(vendedora, 'movimientos', 'invalido'), { ...movimiento, ...datos }));
  }
  await entorno.withSecurityRulesDisabled(contexto => setDoc(doc(contexto.firestore(), 'movimientos', 'historico'), { ...movimiento, motivo: 'ajuste', cantidad: -2, ref: null }));
  await assertFails(setDoc(doc(vendedora, 'productos', 'ultimo'), { existencia: -1, ultimoMov: 'historico' }, { merge: true }));
  await assertFails(setDoc(doc(admin, 'movimientos', 'sin-venta'), { ...movimiento, usuario: 'b' }));
  assert.equal((await getDocFromServer(doc(vendedora, 'productos', 'ultimo'))).data().existencia, 1);
});

test('venta, reserva, anulación, cancelación y ajuste de administración autorizados', { timeout: 30000 }, async () => {
  await preparar({ skus: ['aparte'] });
  const vendedora = entorno.authenticatedContext('a').firestore();
  const encargada = entorno.authenticatedContext('g').firestore();
  const admin = entorno.authenticatedContext('b').firestore();
  await vender(vendedora, 'a', 'venta-legal');
  const reserva = writeBatch(vendedora);
  mover(reserva, vendedora, 'a', { id: 'reservar', sku: 'aparte', cantidad: -1, motivo: 'apartado', ref: 'ap-legal' });
  reserva.set(doc(vendedora, 'apartados', 'ap-legal'), { id: 'ap-legal', usuario: 'a', uid: 'a', estado: 'pendiente', total: 20000, saldo: 20000, abonos: [] });
  await reserva.commit();
  const anular = (db, usuario, id) => {
    const b = writeBatch(db);
    mover(b, db, usuario, { id, sku: 'ultimo', cantidad: 1, motivo: 'anulación', ref: 'venta-legal' });
    b.update(doc(db, 'ventas', 'venta-legal'), { estado: 'anulada', anulacion: { por: usuario, motivo: 'devolución', fecha } });
    return b.commit();
  };
  await assertFails(anular(vendedora, 'a', 'anular-vendedora'));
  await anular(encargada, 'g', 'anular-gestion');
  await assertFails(anular(encargada, 'g', 'anular-otra-vez'));
  const cancelar = writeBatch(encargada);
  mover(cancelar, encargada, 'g', { id: 'cancelar', sku: 'aparte', cantidad: 1, motivo: 'cancelación', ref: 'ap-legal' });
  cancelar.update(doc(encargada, 'apartados', 'ap-legal'), { estado: 'cancelado', cancelacion: { por: 'g', motivo: 'solicitud', fecha } });
  await cancelar.commit();
  assert.equal((await getDocFromServer(doc(admin, 'productos', 'ultimo'))).data().existencia, 1);
  assert.equal((await getDocFromServer(doc(admin, 'productos', 'aparte'))).data().existencia, 1);
  const ajuste = writeBatch(admin);
  mover(ajuste, admin, 'b', { id: 'ajuste-admin', sku: 'ultimo', cantidad: -2, motivo: 'ajuste' });
  await assertFails(ajuste.commit());
  const valido = writeBatch(admin);
  mover(valido, admin, 'b', { id: 'ajuste-admin-valido', sku: 'ultimo', cantidad: -1, motivo: 'ajuste' });
  await valido.commit();
  assert.equal((await getDocFromServer(doc(admin, 'productos', 'ultimo'))).data().existencia, 0);
});

test('una cesta de 24 SKU es atómica en el emulador incluso si falla el último SKU', { timeout: 30000 }, async () => {
  const skus = Array.from({ length: 24 }, (_, i) => 'cesta-' + i);
  await preparar({ skus });
  const db = entorno.authenticatedContext('a').firestore();
  const existencias = async () => {
    const respuesta = await getDocsFromServer(collection(db, 'productos'));
    return new Map(respuesta.docs.map(p => [p.id, p.data().existencia]));
  };
  const ultimo = skus.at(-1);
  await entorno.withSecurityRulesDisabled(contexto => setDoc(doc(contexto.firestore(), 'productos', ultimo), { existencia: 0 }));
  await assertFails(vender(db, 'a', 'cesta-rechazada', true, skus));
  const trasRechazo = await existencias();
  assert.deepEqual(skus.map(sku => trasRechazo.get(sku)), [...skus.slice(0, -1).map(() => 1), 0]);
  assert.equal((await getDocFromServer(doc(db, 'ventas', 'cesta-rechazada'))).exists(), false);
  assert.equal((await getDocFromServer(docCobro(db, 'a', 'venta', 'cesta-rechazada'))).exists(), false);

  await entorno.withSecurityRulesDisabled(contexto => setDoc(doc(contexto.firestore(), 'productos', ultimo), { existencia: 1 }));
  await vender(db, 'a', 'cesta-confirmada', true, skus);
  const trasConfirmar = await existencias();
  assert.ok(skus.every(sku => trasConfirmar.get(sku) === 0));
  assert.equal((await getDocFromServer(doc(db, 'ventas', 'cesta-confirmada'))).exists(), true);
  assert.equal((await getDocFromServer(docCobro(db, 'a', 'venta', 'cesta-confirmada'))).data().estadoSync, 'confirmada_servidor');
});


test('cestas grandes de 32, 48 y 64 SKU: se confirman totalmente o se rechazan sin escrituras parciales', { timeout: 120000 }, async () => {
  for (const cantidad of [32, 48, 64]) {
    const skus = Array.from({ length: cantidad }, (_, i) => 'prueba-grande-' + i);
    await preparar({ skus });
    const db = entorno.authenticatedContext('a').firestore();
    const id = 'cesta-grande-' + cantidad;
    let aceptada = false;
    try {
      await vender(db, 'a', id, true, skus);
      aceptada = true;
    } catch (error) {
      assert.ok(error?.code === 'permission-denied' || error?.code === 'resource-exhausted',
        'Rechazo inesperado: ' + String(error?.code || error));
    }
    const snap = await getDocsFromServer(collection(db, 'productos'));
    const stock = new Map(snap.docs.map(p => [p.id, p.data().existencia]));
    assert.ok(skus.every(sku => stock.get(sku) === (aceptada ? 0 : 1)),
      'No se permiten descuentos parciales para cesta de ' + cantidad + ' SKU');
    assert.equal((await getDocFromServer(doc(db, 'ventas', id))).exists(), aceptada);
    assert.equal((await getDocFromServer(docCobro(db, 'a', 'venta', id))).exists(), aceptada);
    console.log('Cesta de ' + cantidad + ' SKU en emulador: ' + (aceptada ? 'confirmada' : 'rechazada atómicamente'));
  }
});

async function adaptadorReal(dbPorUsuario, escuchas) {
  const { registerHooks } = require('node:module');
  const { pathToFileURL } = require('node:url');
  const archivo = path.resolve(__dirname, '../../js/datos/firebase.js');
  const fuente = readFileSync(archivo, 'utf8');
  const urls = new Map();
  for (const [, nombres, url] of fuente.matchAll(/import \{ ([^}]+) \} from '(https:\/\/www\.gstatic\.com\/firebasejs\/[^']+)'/g)) {
    const codigo = nombres.split(', ').map(n => `export const ${n} = (...a) => globalThis.posSdkEmulado.${n}(...a);`).join('\n');
    urls.set(url, 'data:text/javascript,' + encodeURIComponent(codigo));
  }
  const hooks = registerHooks({
    resolve(specifier, contexto, siguiente) {
      if (urls.has(specifier)) return { url: urls.get(specifier), shortCircuit: true };
      return siguiente(specifier, contexto);
    },
  });
  globalThis.posSdkEmulado = {
    ...require('firebase/firestore'),
    initializeApp: config => config,
    initializeFirestore: config => dbPorUsuario[config.uid],
    getAuth: config => config,
    onAuthStateChanged: (auth, cb) => queueMicrotask(() => cb({ uid: auth.uid })),
    onSnapshot(...args) {
      const quitar = onSnapshot(...args);
      escuchas.add(quitar);
      return () => { escuchas.delete(quitar); quitar(); };
    },
  };
  try { return await import(pathToFileURL(archivo).href); }
  finally { hooks.deregister(); }
}

async function prepararAdaptadores(t, a, b, opciones) {
  const datos = new Map();
  const globals = {
    addEventListener() {},
    navigator: { onLine: true, userAgent: 'Emulador' },
    localStorage: {
      setItem: (k, v) => datos.set(k, v), getItem: k => datos.get(k) ?? null,
      removeItem: k => datos.delete(k), key: i => [...datos.keys()][i], get length() { return datos.size; },
    },
  };
  for (const [clave, value] of Object.entries(globals)) {
    const previo = Object.getOwnPropertyDescriptor(globalThis, clave);
    Object.defineProperty(globalThis, clave, { configurable: true, value });
    t.after(() => previo ? Object.defineProperty(globalThis, clave, previo) : delete globalThis[clave]);
  }
  const escuchas = new Set();
  t.after(() => {
    for (const quitar of escuchas) quitar();
    delete globalThis.posSdkEmulado;
  });
  const { crearFirebase } = await adaptadorReal({ a, b }, escuchas);
  const { leerPendientes, revisarPendientes } = await import('../../js/datos/pendientes.js');
  const abrir = (uid, ajustes = opciones) => crearFirebase({ uid, projectId: proyecto }, ajustes);
  const posA = abrir('a'), posB = b && abrir('b');
  const esperarSesion = pos => new Promise(r => pos.alCambiarSesion(s => { if (s) r(s); }));
  const [sesionA, sesionB] = await Promise.all([posA, posB].filter(Boolean).map(esperarSesion));
  return { posA, posB, sesionA, sesionB, leerPendientes, revisarPendientes, abrir, esperarSesion };
}

test('el adaptador del POS conserva caja, pagos y fecha del segundo cobro y registra su conflicto', { timeout: 45000 }, async t => {
  await preparar();
  const a = entorno.authenticatedContext('a').firestore(), b = entorno.authenticatedContext('b').firestore();
  const { posA, posB, sesionB, leerPendientes, revisarPendientes } = await prepararAdaptadores(t, a, b);
  const producto = doc(a, 'productos', 'ultimo');
  await Promise.all([getDocFromServer(producto), getDocFromServer(doc(b, 'productos', 'ultimo'))]);
  await Promise.all([disableNetwork(a), disableNetwork(b)]);

  const venta = { fecha, lineas: [{ sku: 'ultimo', cantidad: 1 }], total: 22000, pagos: [{ forma: 'efectivo-cop', moneda: 'COP', monto: 22000 }] };
  const [primera, segunda] = await Promise.all([posA.guardarVenta({ ...venta, id: 'pos-a' }), posB.guardarVenta({ ...venta, id: 'pos-b' })]);
  assert.deepEqual([primera.estadoSync, segunda.estadoSync], ['local_pendiente', 'local_pendiente'], JSON.stringify([primera, segunda]));
  assert.equal(leerPendientes('b')[0].datos.cajaId, 'b');

  await enableNetwork(a);
  assert.equal(await posA.esperarSubidas(), true);
  assert.equal(await posA.verificarCobro({ que: 'venta', id: 'pos-a' }), 'confirmada_servidor');
  await enableNetwork(b);
  await revisarPendientes({ sesion: sesionB, almacen: posB });
  assert.equal(await posB.verificarCobro({ que: 'venta', id: 'pos-b' }), 'rechazada_conflicto');
  const conflicto = await posB.verificarServidor('conflictos', 'rechazada-venta-pos-b');
  assert.deepEqual(conflicto.datos.pagos, venta.pagos);
  assert.equal(conflicto.datos.cajaId, 'b');
  assert.equal(conflicto.fecha, fecha);
  assert.equal((await getDocFromServer(producto)).data().existencia, 0);
  assert.equal(await posB.verificarServidor('ventas', 'pos-b'), null);
});


test('reserva, abono y liquidación offline se sincronizan en orden sin descontar stock dos veces', { timeout: 45000 }, async t => {
  await preparar();
  const a = entorno.authenticatedContext('a').firestore();
  const { posA, leerPendientes } = await prepararAdaptadores(t, a);
  const producto = doc(a, 'productos', 'ultimo');
  await getDocFromServer(producto);
  await disableNetwork(a);

  const base = { fecha, cliente: { nombre: 'Cliente QA' }, lineas: [{ sku: 'ultimo', cantidad: 1 }], total: 22000 };
  const efectivo = monto => ({ forma: 'efectivo-cop', moneda: 'COP', monto, equivalenteCop: monto });
  const reserva = { ...base, id: 'reserva-offline', abonos: [] };
  const pago = { ...efectivo(5000), id: 'abono-offline', fecha };
  const venta = { ...base, id: 'liquidacion-offline', abonosPrevios: 5000, pagos: [efectivo(17000)] };
  for (const operar of [
    () => posA.guardarApartado(reserva),
    () => posA.abonarApartado(reserva.id, pago),
    () => posA.abonarApartado(reserva.id, pago),
    () => posA.completarApartado(reserva.id, venta),
  ]) assert.equal((await operar()).estadoSync, 'local_pendiente');
  assert.deepEqual(leerPendientes('a').map(p => p.id), [reserva.id, pago.id, venta.id]);

  await enableNetwork(a);
  assert.equal(await posA.esperarSubidas(), true);
  for (const [que, id] of [['apartado', reserva.id], ['abono', pago.id], ['completar', venta.id]]) {
    assert.equal(await posA.verificarCobro({ que, id }), 'confirmada_servidor');
  }
  const ap = (await getDocFromServer(doc(a, 'apartados', reserva.id))).data();
  const final = (await getDocFromServer(doc(a, 'ventas', venta.id))).data();
  assert.deepEqual(ap.abonos.map(x => [x.id, x.monto, x.cajaId]), [[pago.id, 5000, 'a']]);
  assert.deepEqual([ap.estado, ap.saldo, ap.ventaId], ['completado', 0, venta.id]);
  assert.deepEqual([final.cajaId, final.desdeApartado, final.pagos[0].monto, final.fecha], ['a', reserva.id, 17000, fecha]);
  assert.equal((await getDocFromServer(producto)).data().existencia, 0);
  assert.deepEqual(leerPendientes('a'), []);
});

test('dos sesiones que liquidan la misma reserva offline conservan un solo cobro y un conflicto conciliable', { timeout: 45000 }, async t => {
  await preparar();
  const a = entorno.authenticatedContext('a').firestore(), b = entorno.authenticatedContext('b').firestore();
  const { posA, posB, sesionB, revisarPendientes } = await prepararAdaptadores(t, a, b);
  const reserva = { id: 'misma-reserva', fecha, cliente: { nombre: 'Cliente QA' },
    lineas: [{ sku: 'ultimo', cantidad: 1 }], total: 22000, abonos: [] };
  assert.equal((await posA.guardarApartado(reserva)).estadoSync, 'confirmada_servidor');
  // Las dos pantallas mantienen la reserva en escucha antes de desconectarse.
  await Promise.all([a, b].map(db => new Promise((resolve, reject) => {
    const quitar = onSnapshot(doc(db, 'apartados', reserva.id), { includeMetadataChanges: true }, s => {
      if (s.exists() && !s.metadata.fromCache && !s.metadata.hasPendingWrites) resolve();
    }, reject);
    t.after(quitar);
  })));
  await Promise.all([disableNetwork(a), disableNetwork(b)]);
  const base = { ...reserva, abonosPrevios: 0, pagos: [{ forma: 'efectivo-cop', monto: 22000 }] };
  const [primera, segunda] = await Promise.all([
    posA.completarApartado(reserva.id, { ...base, id: 'liquidacion-a' }),
    posB.completarApartado(reserva.id, { ...base, id: 'liquidacion-b' }),
  ]);
  assert.deepEqual([primera.estadoSync, segunda.estadoSync], ['local_pendiente', 'local_pendiente'], JSON.stringify([primera, segunda]));

  await enableNetwork(a);
  assert.equal(await posA.esperarSubidas(), true);
  await enableNetwork(b);
  await revisarPendientes({ sesion: sesionB, almacen: posB });
  const conflicto = await posB.verificarServidor('conflictos', 'rechazada-completar-liquidacion-b');
  assert.deepEqual([conflicto.apartadoId, conflicto.datos.cajaId, conflicto.datos.pagos[0].monto], [reserva.id, 'b', 22000]);
  assert.equal(await posB.verificarServidor('ventas', 'liquidacion-b'), null);
  assert.equal((await posB.verificarServidor('apartados', reserva.id)).ventaId, 'liquidacion-a');
  assert.equal((await posB.verificarServidor('productos', 'ultimo')).existencia, 0);
});

test('el POS aplica cestas grandes del adaptador completo y el reintento conserva el mismo cobro', { timeout: 90000 }, async t => {
  const cantidades = [24, 32, 48, 64];
  const skus = cantidades.flatMap(n => Array.from({ length: n }, (_, i) => 'pos-' + n + '-' + i));
  await preparar({ skus });
  const a = entorno.authenticatedContext('a').firestore();
  const b = entorno.authenticatedContext('b').firestore();
  const { posA } = await prepararAdaptadores(t, a);
  for (const n of cantidades) {
    const lineas = skus.filter(sku => sku.startsWith('pos-' + n + '-')).map(sku => ({ sku, cantidad: 1 }));
    const total = 10000 * n;
    const venta = { id: 'pos-cesta-' + n, fecha, lineas, total, pagos: [{ forma: 'efectivo-cop', monto: total }] };
    for (let intento = 0; intento < 2; intento++) {
      const resultado = await posA.guardarVenta(venta);
      assert.ok(resultado.ok, JSON.stringify(resultado));
      assert.equal(await posA.esperarSubidas(), true);
      assert.equal(await posA.verificarCobro({ que: 'venta', id: venta.id }), 'confirmada_servidor');
    }
    const guardada = (await getDocFromServer(doc(a, 'ventas', venta.id))).data();
    assert.deepEqual([guardada.cajaId, guardada.fecha, guardada.pagos[0].monto, guardada.lineas.length], ['a', fecha, total, n]);
  }
  const productos = await getDocsFromServer(collection(a, 'productos'));
  const stock = new Map(productos.docs.map(d => [d.id, d.data().existencia]));
  assert.ok(skus.every(sku => stock.get(sku) === 0));
  const movimientos = await getDocsFromServer(collection(b, 'movimientos'));
  assert.equal(movimientos.size, skus.length);
  assert.deepEqual(new Set(movimientos.docs.map(d => d.data().sku)), new Set(skus));
});

test('la actividad crítica exige autoría real y una transición atómica del documento referenciado', async t => {
  await preparar();
  const a = entorno.authenticatedContext('a').firestore(), b = entorno.authenticatedContext('b').firestore();
  const registro = (id, tipo, col, refId, rol = 'vendedora') => ({
    id, tipo, ref: { col, id: refId }, en: serverTimestamp(), uid: 'a', usuario: 'a', rol,
  });
  await t.test('rechaza ventas y aprobaciones inventadas por una vendedora', async () => {
    await assertFails(setDoc(doc(a, 'eventos', 'inventada'), registro('inventada', 'venta.creada', 'ventas', 'ausente')));
    await assertFails(setDoc(doc(a, 'eventos', 'aprobada'), registro('aprobada', 'descuento.aprobado', 'autorizaciones', 'ausente', 'admin')));
  });
  await t.test('admite formato anterior para una venta real, sin suplantación ni repetición', async () => {
    const venta = { id: 'real', usuario: 'a', uid: 'a', cajaId: 'a', estado: 'ok', fecha };
    const conVenta = (id, rol) => {
      const lote = writeBatch(a);
      lote.set(doc(a, 'ventas', venta.id), venta);
      lote.set(doc(a, 'eventos', id), registro(id, 'venta.creada', 'ventas', venta.id, rol));
      return lote.commit();
    };
    await assertFails(conVenta('suplantada', 'admin'));
    await conVenta('real', 'vendedora');
    await assertFails(setDoc(doc(a, 'eventos', 'repetida'), registro('repetida', 'venta.creada', 'ventas', venta.id)));
    await assertFails(getDocFromServer(doc(a, 'eventos', 'real')));
    assert.equal((await getDocFromServer(doc(b, 'eventos', 'real'))).data().rol, 'vendedora');
    await assertFails(updateDoc(doc(b, 'eventos', 'real'), { rol: 'admin' }));
    await assertFails(deleteDoc(doc(b, 'eventos', 'real')));
  });
});

test('solo el admin puede aprobar con su propia identidad y un estado resolutivo', async () => {
  await preparar();
  const a = entorno.authenticatedContext('a').firestore(), b = entorno.authenticatedContext('b').firestore();
  const solicitud = { uid: 'a', usuario: 'a', solicita: 'a', estado: 'pendiente' };
  await assertFails(setDoc(doc(a, 'autorizaciones', 'ajena'), { ...solicitud, uid: 'b', solicita: 'b' }));
  await setDoc(doc(a, 'autorizaciones', 'aut'), solicitud);
  await assertFails(updateDoc(doc(b, 'autorizaciones', 'aut'), { estado: 'aprobada', aprueba: 'a', respondida: fecha }));
  await assertFails(updateDoc(doc(b, 'autorizaciones', 'aut'), { estado: 'inventado', aprueba: 'b', respondida: fecha }));
  await assertFails(updateDoc(doc(a, 'autorizaciones', 'aut'), { estado: 'aprobada', aprueba: 'a', respondida: fecha }));
  await updateDoc(doc(b, 'autorizaciones', 'aut'), { estado: 'aprobada', aprueba: 'b', respondida: fecha });
  assert.equal((await getDocFromServer(doc(a, 'autorizaciones', 'aut'))).data().aprueba, 'b');
});

test('la importación conserva el lote aplicado y reanuda sin sobrescribir existencias cambiadas', { timeout: 45000 }, async t => {
  await preparar({ skus: ['z'] });
  const a = entorno.authenticatedContext('a').firestore(), b = entorno.authenticatedContext('b').firestore();
  const { posB } = await prepararAdaptadores(t, a, b);
  const plan = {
    nuevos: ['i1', 'i2'].map(sku => ({ sku, existencia: 2, costo: 1000 })),
    cambios: [],
    existencias: [{ sku: 'z', antes: 2, despues: 5 }],
  };
  const fallo = await posB.aplicarImportacion(plan, { existencias: true });
  assert.equal(fallo.ok, false);
  assert.equal(fallo.error, 'conflicto');
  assert.equal(fallo.lotesAplicados, 1);
  const id = fallo.importacionId;
  assert.equal(typeof id, 'string');
  const cabecera = doc(b, 'importaciones', id);
  const lote = doc(b, 'importaciones', id, 'lotes', '0');
  const detalle = doc(b, 'importaciones', id, 'lotes', '0', 'detalles', 'i1');
  assert.equal((await getDocFromServer(cabecera)).data().siguiente, 1);
  assert.equal((await getDocFromServer(lote)).data().uid, 'b');
  assert.equal((await getDocFromServer(detalle)).data().existenciaAntes, null);
  const aplicado = (await getDocFromServer(detalle)).data();
  assert.equal(aplicado.existenciaDespues, 2);
  const mov = (await getDocFromServer(doc(b, 'movimientos', aplicado.movimientoId))).data();
  assert.equal(mov.importacionId, id);
  assert.equal(mov.loteImportacion, '0');
  assert.equal(mov.cantidad, 2);
  await assertFails(setDoc(doc(b, 'movimientos', 'importacion-falsa'), { ...mov, id: 'importacion-falsa' }));
  assert.equal((await getDocFromServer(doc(b, 'productos', 'z'))).data().existencia, 1);
  await assertFails(updateDoc(detalle, { existenciaDespues: 99 }));
  await assertFails(deleteDoc(lote));
  await assertFails(getDocFromServer(doc(a, 'importaciones', id)));

  await updateDoc(doc(b, 'productos', 'z'), { existencia: 2 });
  await updateDoc(doc(b, 'productos', 'i1'), { existencia: 1 });
  const recuperada = await posB.aplicarImportacion(plan, { existencias: true });
  assert.equal(recuperada.ok, true);
  assert.equal(recuperada.importacionId, id);
  assert.equal((await getDocFromServer(cabecera)).data().siguiente, 2);
  assert.equal((await getDocFromServer(doc(b, 'productos', 'i1'))).data().existencia, 1);
  assert.equal((await getDocFromServer(doc(b, 'productos', 'z'))).data().existencia, 5);
});

test('caja, descuentos, ajustes y cliente generan sus eventos desde el adaptador', { timeout: 45000 }, async t => {
  await preparar();
  await entorno.withSecurityRulesDisabled(contexto => deleteDoc(doc(contexto.firestore(), 'cajas', 'a')));
  const a = entorno.authenticatedContext('a').firestore(), b = entorno.authenticatedContext('b').firestore();
  const { posA, posB } = await prepararAdaptadores(t, a, b);
  const caja = await posA.abrirCaja({ COP: 10000 });
  assert.equal(caja.ok, true);
  assert.equal((await posA.movimientoCaja(caja.id, { tipo: 'salida', forma: 'efectivo-cop', monto: 1000, moneda: 'COP' })).ok, true);
  assert.equal((await posA.cerrarCaja(caja.id, { totalCop: 0 })).ok, true);

  const solicitud = await posA.solicitarAutorizacion({ tipo: 'monto', valor: 1000, subtotal: 22000 });
  assert.equal(solicitud.ok, true);
  assert.equal((await posB.responderAutorizacion(solicitud.id, true)).ok, true);
  assert.equal((await posB.ajustarExistencia('ultimo', 1, 'conteo sintético')).ok, true);
  assert.equal((await posB.guardarAjustes('tasas', { copPorUsd: 4100 })).ok, true);
  assert.equal((await posA.guardarCliente({ telefono: '+573001234567', nombre: 'Persona sintética' })).ok, true);
  assert.equal(await posA.esperarSubidas(), true);
  assert.equal(await posB.esperarSubidas(), true);

  const eventos = new Map((await getDocsFromServer(collection(b, 'eventos'))).docs.map(s => [s.data().tipo, s.data()]));
  for (const [tipo, uid] of [
    ['caja.abierta', 'a'], ['caja.salida', 'a'], ['caja.cerrada', 'a'], ['descuento.pedido', 'a'],
    ['descuento.aprobado', 'b'], ['inventario.ajuste', 'b'], ['ajustes.cambiados', 'b'], ['cliente.guardado', 'a'],
  ]) {
    assert.equal(eventos.get(tipo)?.uid, uid, tipo);
    assert.ok(eventos.get(tipo).en.toMillis() > 0, tipo);
  }
  assert.doesNotMatch(eventos.get('cliente.guardado').resumen, /Persona sintética/);
});

test('guardarVenta conserva 64 SKU sin red y vacía su cola ordenada al reabrir, incluso con la opción desactivada', { timeout: 45000 }, async t => {
  const skus = Array.from({ length: 64 }, (_, i) => 'servidor-' + i);
  await preparar({ skus });
  const a = entorno.authenticatedContext('a').firestore(), b = entorno.authenticatedContext('b').firestore();
  const { posA, leerPendientes, revisarPendientes, abrir, esperarSesion } = await prepararAdaptadores(t, a, b, { ventasAtomicas: true });
  const disparador = process.env.POS_CESTAS_DISPARADOR_LOCAL === '1';
  const prepararVenta = (id, codigos) => ({
    id, fecha, subtotal: 11000 * codigos.length, total: 11000 * codigos.length, cliente: { nombre: 'Cliente sintético' },
    pagos: [{ forma: 'efectivo-cop', nombre: 'Efectivo pesos', moneda: 'COP', monto: 11000 * codigos.length, equivalenteCop: 11000 * codigos.length }],
    lineas: codigos.map(sku => ({ sku, cantidad: 1, tramo: codigos.length >= 48 ? 4 : 0,
      precioUnit: 11000, subtotal: 11000, descuento: 0, oferta: false, comision: codigos.length >= 48 ? 1000 : 4000, reducida: false })),
  });
  const v1 = prepararVenta('cola-grande', skus), v2 = prepararVenta('cola-siguiente', ['ultimo']);
  const solicitud = id => doc(a, 'usuarios', 'a', 'solicitudesVenta', id);
  const cajas = query(collection(a, 'cajas'), where('usuario', '==', 'a'), where('estado', '==', 'abierta'));
  assert.equal((await getDocsFromServer(cajas)).size, 1);
  await disableNetwork(a);
  navigator.onLine = false;
  const fueraDePresupuesto = prepararVenta('cesta-fuera-de-presupuesto', Array.from({ length: 249 }, (_, i) => 's' + i));
  assert.deepEqual(await posA.guardarVenta(fueraDePresupuesto), { ok: false, error: 'limite-venta' });
  assert.deepEqual(leerPendientes('a'), []);
  assert.equal((await posA.guardarVenta(v1)).estadoSync, 'local_pendiente');
  assert.equal((await posA.guardarVenta(v1)).estadoSync, 'local_pendiente');
  assert.equal((await posA.guardarVenta(v2)).estadoSync, 'local_pendiente');
  const pendientes = leerPendientes('a');
  assert.deepEqual(pendientes.map(p => [p.id, p.orden, p.datos.cajaId, p.datos.offline]), [
    [v1.id, 1, 'a', true], [v2.id, 2, 'a', true],
  ]);
  assert.equal(localStorage.getItem('pos-cobro-a:venta:' + v1.id), null);
  assert.equal((await getDocFromServer(doc(b, 'ventas', v1.id))).exists(), false);

  // Otra sesión cerró la caja; la recuperación conserva la caja y los pagos de origen.
  await entorno.withSecurityRulesDisabled(ctx => updateDoc(doc(ctx.firestore(), 'cajas', 'a'), { estado: 'cerrada' }));
  const reabierto = abrir('a', { ventasAtomicas: false }), sesion = await esperarSesion(reabierto);
  assert.equal(await reabierto.estadoCobro('venta', v1.id), 'local_pendiente');
  await enableNetwork(a);
  navigator.onLine = true;
  const ctx = { sesion, almacen: reabierto };
  if (disparador) {
    const tope = Date.now() + 15000;
    while (leerPendientes('a').length && Date.now() < tope) await revisarPendientes(ctx);
  } else {
    const { procesar } = servicioVentas();
    await revisarPendientes(ctx); // Primer intento con el procesador aún sin respuesta.
    assert.equal((await getDocFromServer(solicitud(v1.id))).exists(), true);
    assert.equal((await getDocFromServer(solicitud(v2.id))).exists(), false);
    assert.equal((await getDocsFromServer(collection(b, 'conflictos'))).size, 0);
    assert.equal(leerPendientes('a').length, 2);
    assert.equal(await procesar('a', v1.id), 'confirmada_servidor');
    const confirmarSegunda = new Promise((resolve, reject) => {
      const quitar = onSnapshot(solicitud(v2.id), s => {
        if (s.exists() && !s.metadata.hasPendingWrites) { quitar(); procesar('a', v2.id).then(resolve, reject); }
      }, reject);
      t.after(quitar);
    });
    await Promise.all([revisarPendientes(ctx), confirmarSegunda]);
  }
  await revisarPendientes(ctx);
  assert.deepEqual(leerPendientes('a'), []);
  assert.equal(await reabierto.estadoCobro('venta', v1.id), 'confirmada_servidor');
  const leerVenta = v => getDocFromServer(doc(b, 'ventas', v.id)).then(s => s.data());
  let [grande, siguiente] = await Promise.all([v1, v2].map(leerVenta));
  if (disparador) {
    const tope = Date.now() + 5000;
    while ((!grande?.numero || !siguiente?.numero) && Date.now() < tope) {
      await new Promise(r => setTimeout(r, 100));
      [grande, siguiente] = await Promise.all([v1, v2].map(leerVenta));
    }
  }
  assert.deepEqual([grande.cajaId, grande.fecha, grande.pagos, grande.lineas.length, grande.numero],
    ['a', fecha, v1.pagos, 64, 'V-0001']);
  assert.equal(siguiente.numero, 'V-0002');
  assert.equal((await getDocsFromServer(collection(b, 'movimientos'))).size, 65);
});

test('anular una venta de apartado devuelve abono y saldo por sus formas originales', { timeout: 30000 }, async t => {
  await preparar();
  const a = entorno.authenticatedContext('a').firestore(), b = entorno.authenticatedContext('b').firestore();
  const { posA, posB } = await prepararAdaptadores(t, a, b);
  const id = 'anular-apartado-pos';
  const v = { id: 'venta-de-apartado-pos', fecha, lineas: [{ sku: 'ultimo', cantidad: 1 }], total: 22000 };
  assert.equal((await posA.guardarApartado({ ...v, id, abonos: [{ forma: 'efectivo-cop', moneda: 'COP', monto: 10000, equivalenteCop: 10000 }] })).ok, true);
  assert.equal(await posA.esperarSubidas(), true);
  assert.equal((await posA.completarApartado(id, { ...v, abonosPrevios: 10000,
    pagos: [{ forma: 'transferencia-cop', moneda: 'COP', monto: 12000 }] })).ok, true);
  assert.equal(await posA.esperarSubidas(), true);
  assert.equal((await posB.anularVenta(v.id, 'Anulación total de control')).ok, true);
  assert.equal(await posB.esperarSubidas(), true);
  const caja = (await getDocFromServer(doc(b, 'cajas', 'a'))).data();
  assert.deepEqual(caja.movimientos.map(m => [m.tipo, m.forma, m.monto]), [
    ['salida', 'efectivo-cop', 10000], ['salida', 'transferencia-cop', 12000],
  ]);
  assert.equal((await getDocFromServer(doc(b, 'productos', 'ultimo'))).data().existencia, 1);
});

test('dos ajustes administrativos concurrentes preservan la última unidad sin saldo negativo', { timeout: 30000 }, async t => {
  await preparar();
  await entorno.withSecurityRulesDisabled(ctx => updateDoc(doc(ctx.firestore(), 'usuarios', 'a'), { rol: 'admin' }));
  const a = entorno.authenticatedContext('a').firestore(), b = entorno.authenticatedContext('b').firestore();
  const { posA, posB } = await prepararAdaptadores(t, a, b);
  assert.deepEqual((await Promise.all([posA.obtener('productos', 'ultimo'), posB.obtener('productos', 'ultimo')])).map(p => p.existencia), [1, 1]);
  await Promise.all([posA.ajustarExistencia('ultimo', -1, 'Conteo', 'A'), posB.ajustarExistencia('ultimo', -1, 'Conteo', 'B')]);
  await Promise.all([posA.esperarSubidas(), posB.esperarSubidas()]);
  assert.equal((await getDocFromServer(doc(b, 'productos', 'ultimo'))).data().existencia, 0);
  assert.equal((await getDocsFromServer(collection(b, 'movimientos'))).size, 1);
});

test('gestión no puede registrar dos liquidaciones simultáneas de la misma comisión', { timeout: 30000 }, async t => {
  await preparar();
  await entorno.withSecurityRulesDisabled(async ctx => {
    const db = ctx.firestore();
    await updateDoc(doc(db, 'usuarios', 'a'), { rol: 'encargada' });
    await setDoc(doc(db, 'ventas', 'comision-compartida'), { id: 'comision-compartida', estado: 'ok',
      uid: 'g', usuario: 'g', fecha, lineas: [{ comision: 4000 }] });
  });
  const a = entorno.authenticatedContext('a').firestore(), b = entorno.authenticatedContext('b').firestore();
  const { posA, posB } = await prepararAdaptadores(t, a, b);
  const reg = { ventas: ['comision-compartida'], vendedor: 'g', desde: '2026-11-21', hasta: '2026-11-21', monto: 4000 };
  const respuestas = await Promise.all([posA.pagarComisiones(reg), posB.pagarComisiones(reg)]);
  assert.equal(respuestas.filter(r => r.ok).length, 1);
  assert.deepEqual((await getDocsFromServer(collection(b, 'comisiones'))).docs.map(s => s.data().monto), [4000]);
});

test('el restablecimiento administrativo de PIN conserva el UID mientras quede una caja abierta', async t => {
  await preparar();
  await entorno.withSecurityRulesDisabled(ctx => setDoc(doc(ctx.firestore(), 'cajaAbierta', 'a'), { cajaId: 'a', desde: fecha }));
  const b = entorno.authenticatedContext('b').firestore();
  const a = entorno.authenticatedContext('a').firestore();
  const { posB: admin } = await prepararAdaptadores(t, a, b);
  assert.deepEqual(await admin.cambiarPin('a', '9876'), { ok: false, error: 'caja-abierta' });
  assert.equal((await getDocFromServer(doc(b, 'usuarios', 'a'))).data().activo, true);
});

test('el lote histórico de liquidación sin marca conserva el monto reservado y crea ambos documentos juntos', async () => {
  await preparar();
  const a = entorno.authenticatedContext('a').firestore();
  await disableNetwork(a);
  const venta = doc(a, 'ventas', 'historica-ap');
  const apartado = doc(a, 'apartados', 'ap');
  const lote = writeBatch(a);
  lote.set(venta, { id: venta.id, uid: 'a', usuario: 'a', estado: 'ok', cajaId: 'a',
    desdeApartado: 'ap', total: 22000, abonosPrevios: 0, fecha, pagos: [{ forma: 'efectivo-cop', monto: 22000 }] });
  lote.update(apartado, { estado: 'completado', ventaId: venta.id, saldo: 0 });
  const guardadaLocal = esperarLocal(venta);
  const enviada = lote.commit();
  assert.equal((await guardadaLocal).id, venta.id);
  await enableNetwork(a);
  await enviada;
  assert.equal((await getDocFromServer(venta)).data().total, 22000);
  assert.equal((await getDocFromServer(apartado)).data().ventaId, venta.id);
});

test('una liquidación histórica de comisiones conserva el formato e identifica a su gestora', async () => {
  await preparar();
  const g = entorno.authenticatedContext('g').firestore();
  const b = entorno.authenticatedContext('b').firestore();
  const id = 'comision-historica';
  const registro = { id, por: 'g', vendedor: 'a', desde: '2026-11-21', hasta: '2026-11-21', monto: 4000, fecha };
  await setDoc(doc(g, 'comisiones', id), registro);
  assert.deepEqual((await getDocFromServer(doc(b, 'comisiones', id))).data(), registro);
  await assertFails(updateDoc(doc(g, 'comisiones', id), { por: 'b' }));
});

test('admin abre y cierra caja personal automática; vendedora no puede crear caja personal', async () => {
  await preparar();
  const admin = entorno.authenticatedContext('b').firestore();
  const vendedora = entorno.authenticatedContext('a').firestore();

  const cajaAdmin = doc(admin, 'cajas', 'qa-admin-personal');
  const punteroAdmin = doc(admin, 'cajaAbierta', 'b');
  const apertura = writeBatch(admin);
  apertura.set(punteroAdmin, { cajaId: 'qa-admin-personal', desde: fecha });
  apertura.set(cajaAdmin, {
    id: 'qa-admin-personal', uid: 'b', usuario: 'b', tipo: 'personal',
    estado: 'abierta', abierta: fecha, fondo: { COP: 0, USD: 0, BS: 0 }, movimientos: [],
  });
  await apertura.commit();
  assert.deepEqual((await getDocFromServer(cajaAdmin)).data().fondo, { COP: 0, USD: 0, BS: 0 });
  assert.equal((await getDocFromServer(cajaAdmin)).data().tipo, 'personal');
  assert.equal((await getDocFromServer(punteroAdmin)).data().cajaId, 'qa-admin-personal');

  const intentoVendedora = writeBatch(vendedora);
  intentoVendedora.set(doc(vendedora, 'cajaAbierta', 'a'), {
    cajaId: 'qa-vendedora-personal', desde: fecha,
  });
  intentoVendedora.set(doc(vendedora, 'cajas', 'qa-vendedora-personal'), {
    id: 'qa-vendedora-personal', uid: 'a', usuario: 'a', tipo: 'personal',
    estado: 'abierta', abierta: fecha, fondo: { COP: 0, USD: 0, BS: 0 }, movimientos: [],
  });
  await assertFails(intentoVendedora.commit());
  assert.equal((await getDocFromServer(doc(admin, 'cajaAbierta', 'a'))).exists(), false);
  assert.equal((await getDocFromServer(doc(admin, 'cajas', 'qa-vendedora-personal'))).exists(), false);

  const cierre = writeBatch(admin);
  cierre.update(cajaAdmin, { estado: 'cerrada', cierre: { fecha, porArquear: false } });
  cierre.delete(punteroAdmin);
  await cierre.commit();
  const cerrada = (await getDocFromServer(cajaAdmin)).data();
  assert.equal(cerrada.estado, 'cerrada');
  assert.deepEqual(cerrada.cierre, { fecha, porArquear: false });
  assert.equal((await getDocFromServer(punteroAdmin)).exists(), false);
});

test('encargada abre caja personal y vendedora conserva apertura y arqueo de caja física', async () => {
  await preparar();
  for (const [usuario, tipo, fondo] of [['g', 'personal', 0], ['a', 'tienda', 20000]]) {
    const db = entorno.authenticatedContext(usuario).firestore();
    const caja = doc(db, 'cajas', 'qa-caja-' + usuario), puntero = doc(db, 'cajaAbierta', usuario);
    const apertura = writeBatch(db);
    apertura.set(caja, { id: caja.id, uid: usuario, usuario, tipo, estado: 'abierta', abierta: fecha,
      fondo: { COP: fondo, USD: 0, BS: 0 }, movimientos: [] });
    apertura.set(puntero, { cajaId: caja.id, desde: fecha });
    await apertura.commit();
    assert.equal((await getDocFromServer(puntero)).data().cajaId, caja.id);
    assert.equal((await getDocFromServer(caja)).data().fondo.COP, fondo);
    const cierre = writeBatch(db);
    const arqueo = tipo === 'tienda' ? { contado: { COP: fondo, USD: 0, BS: 0 } } : {};
    cierre.update(caja, { estado: 'cerrada', cierre: { fecha, ...arqueo, porArquear: false } });
    cierre.delete(puntero);
    await cierre.commit();
    assert.deepEqual((await getDocFromServer(caja)).data().cierre, { fecha, ...arqueo, porArquear: false });
    assert.equal((await getDocFromServer(puntero)).exists(), false);
  }
});

const envMatriz = {
  POS_QA_PROJECT_ID: 'punto-de-venta-comic-shop', POS_QA_ALLOW_EXISTING_PROJECT: 'punto-de-venta-comic-shop',
  POS_QA_CONFIRM_NONOPERATIVE: 'SI_POS_NO_OPERATIVO', POS_QA_API_KEY: 'sintetica',
  POS_QA_USUARIO: ' B ', POS_QA_PIN: '0000', POS_QA_CONFIRM_WRITES: 'SI_DATOS_SINTETICOS',
  POS_QA_VENTAS_PROCESADAS: '0', POS_QA_RUN_ID: 'control-sintetico',
};

async function prepararMatriz() {
  await preparar();
  await entorno.withSecurityRulesDisabled(ctx => setDoc(doc(ctx.firestore(), 'logins', 'b'), { email: 'b@example.test', uid: 'b' }));
  const db = entorno.authenticatedContext('b').firestore();
  const sdk = { ...require('firebase/firestore'), getFirestore: () => db };
  const auth = {
    initializeAuth() {}, signOut() {},
    async signInWithEmailAndPassword(_, correo, clave) {
      assert.deepEqual([correo, clave], ['b@example.test', 'cs-0000']);
      return { user: { uid: 'b', getIdTokenResult: async () => ({ claims: { aud: envMatriz.POS_QA_PROJECT_ID } }) } };
    },
  };
  const modulos = { 'firebase/app': { initializeApp() {}, deleteApp() {} }, 'firebase/auth': auth, 'firebase/firestore': sdk };
  return { db, sdk, auth, cargar: nombre => modulos[nombre] };
}

test('precheck usa el acceso del POS y solo lee con cualquier estado de caja, aun con escrituras confirmadas', async () => {
  const { db, sdk, cargar } = await prepararMatriz();
  const env = { ...envMatriz, POS_QA_SOLO_PRECHECK: '1' };
  for (const metodo of ['runTransaction', 'writeBatch', 'setDoc', 'updateDoc', 'deleteDoc', 'addDoc']) {
    sdk[metodo] = () => assert.fail('El precheck intentó escribir con ' + metodo);
  }
  const puntero = doc(db, 'cajaAbierta', 'b');
  const referencia = await ejecutarMatrizRemota(env, cargar);
  assert.deepEqual(referencia, { modo: 'solo-lectura', proyecto: env.POS_QA_PROJECT_ID, adminActivo: true,
    cajaPersonalExistente: false, cajaFisicaExistente: false, ventasEjecutadas: 0, sinPunteroDeCaja: true });
  for (const tipo of ['personal', 'tienda']) {
    await entorno.withSecurityRulesDisabled(async ctx => {
      const dbSinReglas = ctx.firestore();
      await setDoc(doc(dbSinReglas, 'cajas', 'b'), { usuario: 'b', uid: 'b', estado: 'abierta', tipo });
      await setDoc(doc(dbSinReglas, 'cajaAbierta', 'b'), { cajaId: 'b', desde: fecha });
    });
    assert.deepEqual(await ejecutarMatrizRemota(env, cargar), { ...referencia, cajaPersonalExistente: tipo === 'personal',
      cajaFisicaExistente: tipo === 'tienda', sinPunteroDeCaja: false });
    assert.deepEqual((await getDocFromServer(puntero)).data(), { cajaId: 'b', desde: fecha });
  }
});

test('matriz bloquea falta de confirmación y una sesión Auth de otro proyecto', async () => {
  await assert.rejects(ejecutarMatrizRemota({ ...envMatriz, POS_QA_CONFIRM_WRITES: undefined },
    () => assert.fail('La matriz abrió Firebase')), /confirmar las escrituras/);
  await assert.rejects(ejecutarMatrizRemota({ ...envMatriz, POS_QA_RUN_ID: undefined },
    () => assert.fail('La matriz abrió Firebase')), /POS_QA_RUN_ID/);
  const { auth, cargar } = await prepararMatriz();
  auth.signInWithEmailAndPassword = async () => ({ user: { uid: 'b', getIdTokenResult: async () => ({ claims: { aud: 'otro-proyecto' } }) } });
  await assert.rejects(ejecutarMatrizRemota({ ...envMatriz, POS_QA_SOLO_PRECHECK: '1' }, cargar), /pertenece a otro proyecto/);
});

test('matriz conserva cajas existentes y no duplica la venta de una ejecución interrumpida', async () => {
  const { db, cargar } = await prepararMatriz();
  const puntero = doc(db, 'cajaAbierta', 'b'), cajaPrevia = doc(db, 'cajas', 'b');
  const cajaSintetica = doc(db, 'cajas', 'qa-control-sintetico-caja');
  const previa = (await getDocFromServer(cajaPrevia)).data();
  const abierto = { cajaId: 'b', desde: fecha };
  await setDoc(puntero, abierto);
  await assert.rejects(ejecutarMatrizRemota(envMatriz, cargar), /ya tiene un puntero/);
  assert.deepEqual((await getDocFromServer(cajaPrevia)).data(), previa);
  assert.deepEqual((await getDocFromServer(puntero)).data(), abierto);
  assert.equal((await getDocFromServer(cajaSintetica)).exists(), false);
  await deleteDoc(puntero);

  const productoPrevio = doc(db, 'productos', 'qa-control-sintetico-v-8-s-7');
  await setDoc(productoPrevio, { existencia: 4 });
  await assert.rejects(ejecutarMatrizRemota(envMatriz, cargar), /Ya hay documentos para la cesta/);
  const venta = doc(db, 'ventas', 'qa-control-sintetico-v-1');
  const guardada = (await getDocFromServer(venta)).data();
  assert.equal(guardada.cajaId, cajaSintetica.id);
  assert.equal((await getDocFromServer(cajaSintetica)).data().cierre.porArquear, false);
  assert.equal((await getDocFromServer(puntero)).exists(), false);
  assert.deepEqual((await getDocFromServer(productoPrevio)).data(), { existencia: 4 });
  assert.equal((await getDocFromServer(doc(db, 'productos', 'qa-control-sintetico-v-8-s-0'))).exists(), false);
  await assert.rejects(ejecutarMatrizRemota(envMatriz, cargar), /identificador de ejecución ya se usó/);
  assert.deepEqual((await getDocFromServer(venta)).data(), guardada);
});


function solicitarApartado(db, que, refId, apartadoId, datos, uid = 'a') {
  return setDoc(doc(db, 'usuarios', uid, 'solicitudesVenta', que + ':' + refId), {
    cobro: { que, refId, apartadoId, datos: { id: refId, cajaId: uid, fecha, creada: fecha,
      offline: true, tasas: { copPorUsd: 4000 }, ...datos } },
    dispositivo: 'qa-2.0.1', version: 'prueba', orden: 1, recibida: serverTimestamp(),
  });
}

const efectivoCop = monto => ({ forma: 'efectivo-cop', nombre: 'Efectivo pesos', moneda: 'COP', monto, equivalenteCop: monto });
const nequi = monto => ({ forma: 'transferencia-cop', nombre: 'Nequi', moneda: 'COP', monto, equivalenteCop: monto });
const efectivoUsd = monto => ({ forma: 'efectivo-usd', nombre: 'Efectivo dólares', moneda: 'USD', monto, equivalenteCop: monto * 4000 });

test('2.0.1: abono compuesto es indivisible, exige equivalentes válidos y conserva abonos históricos', { timeout: 30000 }, async () => {
  const { procesar } = servicioVentas();
  await preparar();
  await entorno.withSecurityRulesDisabled(async c => {
    const db = c.firestore();
    await setDoc(doc(db, 'ajustes', 'tasas'), { copPorUsd: 4000 });
    await updateDoc(doc(db, 'apartados', 'ap'), { saldo: 18000, abonos: [
      { id: 'anterior', cajaId: 'a', usuario: 'a', forma: 'efectivo-usd', moneda: 'USD', monto: 1, equivalenteCop: 4000, fecha },
    ] });
  });
  const a = entorno.authenticatedContext('a').firestore(), b = entorno.authenticatedContext('b').firestore();
  const apartado = () => getDocFromServer(doc(a, 'apartados', 'ap')).then(s => s.data());
  await solicitarApartado(a, 'abono', 'invalido', 'ap', { pagos: [efectivoCop(3000), { ...efectivoUsd(1), equivalenteCop: 1000 }] });
  assert.equal(await procesar('a', 'abono:invalido'), 'rechazada_conflicto');
  assert.equal((await apartado()).saldo, 18000);
  assert.deepEqual((await apartado()).abonos.map(p => p.id), ['anterior']);
  await assertFails(solicitarApartado(b, 'abono', 'ajeno', 'ap', { pagos: [efectivoCop(1)] }));
  await solicitarApartado(a, 'abono', 'mixto', 'ap', { pagos: [efectivoCop(3000), efectivoUsd(1)] });
  await assertFails(solicitarApartado(a, 'abono', 'mixto', 'ap', { pagos: [efectivoCop(1)] }));
  const entregas = await Promise.all([procesar('a', 'abono:mixto'), procesar('a', 'abono:mixto')]);
  assert.deepEqual(entregas, ['confirmada_servidor', 'confirmada_servidor']);
  const ap = await apartado();
  assert.equal(ap.saldo, 11000);
  assert.deepEqual(ap.abonos.map(p => p.id), ['anterior', 'mixto-0', 'mixto-1']);
  assert.equal(ap.abonos[2].tasas.copPorUsd, 4000);
  assert.equal(ap.abonos[2].cajaId, 'a');
  assert.equal((await getDocsFromServer(query(collection(b, 'eventos'), where('tipo', '==', 'apartado.abono')))).size, 1);

  // Saldo leído por dos operadores a la vez: solo un grupo cabe.
  await Promise.all([
    solicitarApartado(a, 'abono', 'compite-a', 'ap', { pagos: [efectivoCop(7000)] }),
    solicitarApartado(b, 'abono', 'compite-b', 'ap', { pagos: [efectivoCop(7000)] }, 'b'),
  ]);
  assert.deepEqual((await Promise.all([procesar('a', 'abono:compite-a'), procesar('b', 'abono:compite-b')])).sort(),
    ['confirmada_servidor', 'rechazada_conflicto']);
  assert.equal((await apartado()).saldo, 4000);
});

test('2.0.1: alta reservada y liquidación usan pagos válidos y mantienen stock, precios y abonos originales', { timeout: 30000 }, async () => {
  const { procesar } = servicioVentas();
  await preparar();
  const a = entorno.authenticatedContext('a').firestore();
  const linea = { sku: 'ultimo', cantidad: 1, tramo: 0, precioUnit: 11000, subtotal: 11000,
    oferta: false, descuento: 0, comision: 4000, reducida: false };
  await solicitarApartado(a, 'apartado', 'alta-invalida', 'alta-invalida',
    { total: 11000, subtotal: 11000, lineas: [linea], pagos: [efectivoCop(12000)] });
  assert.equal(await procesar('a', 'apartado:alta-invalida'), 'rechazada_conflicto');
  assert.equal((await getDocFromServer(doc(a, 'apartados', 'alta-invalida'))).exists(), false);
  const existencia = async () => (await getDocFromServer(doc(a, 'productos', 'ultimo'))).data().existencia;
  assert.equal(await existencia(), 1);
  await solicitarApartado(a, 'apartado', 'alta', 'alta',
    { total: 11000, subtotal: 11000, lineas: [linea], pagos: [efectivoCop(3000)] });
  assert.equal(await procesar('a', 'apartado:alta'), 'confirmada_servidor');
  const apartadoRef = doc(a, 'apartados', 'alta');
  assert.equal((await getDocFromServer(apartadoRef)).data().saldo, 8000);
  assert.equal(await existencia(), 0);
  await assertFails(updateDoc(apartadoRef, { saldo: 7000, abonos: [{ equivalenteCop: 3000 }, { equivalenteCop: 1000 }] }));
  await entorno.withSecurityRulesDisabled(async c => updateDoc(doc(c.firestore(), 'productos', 'ultimo'), { precios: [99999] }));
  await solicitarApartado(a, 'completar', 'pago-insuficiente', 'alta',
    { total: 11000, abonosPrevios: 3000, pagos: [efectivoCop(7000)] });
  assert.equal(await procesar('a', 'completar:pago-insuficiente'), 'rechazada_conflicto');
  assert.equal((await getDocFromServer(apartadoRef)).data().saldo, 8000);
  assert.equal((await getDocFromServer(doc(a, 'ventas', 'pago-insuficiente'))).exists(), false);
  await solicitarApartado(a, 'completar', 'liquidar', 'alta',
    { total: 11000, abonosPrevios: 3000, pagos: [efectivoCop(8000)], vuelto: null });
  assert.equal(await procesar('a', 'completar:liquidar'), 'confirmada_servidor');
  assert.equal(await procesar('a', 'completar:liquidar'), 'confirmada_servidor');
  const venta = (await getDocFromServer(doc(a, 'ventas', 'liquidar'))).data();
  assert.deepEqual([venta.total, venta.abonosPrevios, venta.lineas[0].precioUnit, venta.numero], [11000, 3000, 11000, 'V-0001']);
  const ap = (await getDocFromServer(apartadoRef)).data();
  assert.deepEqual([ap.estado, ap.saldo, ap.abonos[0].id], ['completado', 0, 'alta-0']);
  assert.equal(await existencia(), 0);
});

test('2.0.1: la cola offline de apartados conserva el comprobante al reabrir y contabiliza tras confirmación', { timeout: 45000 }, async t => {
  const { procesar } = servicioVentas();
  await preparar();
  const a = entorno.authenticatedContext('a').firestore();
  const { posA, abrir, esperarSesion, leerPendientes, revisarPendientes } = await prepararAdaptadores(t, a, null, { apartadosAtomicos: true });
  const cajas = query(collection(a, 'cajas'), where('usuario', '==', 'a'), where('estado', '==', 'abierta'));
  assert.equal((await getDocsFromServer(cajas)).size, 1);
  globalThis.navigator.onLine = false;
  await disableNetwork(a);
  const abono = { id: 'sin-red', fecha, tasas: { copPorUsd: null }, pagos: [efectivoCop(3000)] };
  assert.deepEqual(await posA.abonarApartado('ap', abono), { ok: true, offline: true, estadoSync: 'local_pendiente' });
  const [p] = leerPendientes('a');
  assert.deepEqual(p.datos.pagos, abono.pagos);
  const reabierto = abrir('a');
  const sesion = await esperarSesion(reabierto);
  globalThis.navigator.onLine = true;
  await enableNetwork(a);
  const conciliar = revisarPendientes({ sesion, almacen: reabierto });
  const solicitud = doc(a, 'usuarios', 'a', 'solicitudesVenta', 'abono:sin-red');
  await new Promise((r, e) => {
    const quitar = onSnapshot(solicitud, { includeMetadataChanges: true }, s => {
      if (s.exists() && !s.metadata.hasPendingWrites) { quitar(); r(); }
    }, e);
  });
  assert.equal(await procesar('a', 'abono:sin-red'), 'confirmada_servidor');
  await conciliar;
  assert.deepEqual(leerPendientes('a'), []);
  assert.equal((await getDocFromServer(doc(a, 'apartados', 'ap'))).data().saldo, 19000);
});

test('2.0.1: la aprobación del carrito se conserva al apartar y no se vuelve a aplicar en venta', { timeout: 30000 }, async () => {
  const { procesar } = servicioVentas();
  await preparar();
  const carrito = 'carrito-con-descuento', id = 'reserva-con-descuento';
  const linea = { sku: 'ultimo', cantidad: 1, tramo: 0, precioUnit: 11000, subtotal: 11000,
    oferta: false, descuento: 1000, comision: 2000, reducida: true };
  await entorno.withSecurityRulesDisabled(async c => {
    const db = c.firestore();
    await updateDoc(doc(db, 'productos', 'ultimo'), { existencia: 2 });
    await setDoc(doc(db, 'autorizaciones', 'descuento-autorizado'), {
      estado: 'aprobada', uid: 'a', usuario: 'a', ventaId: carrito, aprueba: 'b',
      tipo: 'monto', valor: 1000, subtotal: 11000,
      firmaCarrito: JSON.stringify([JSON.stringify([carrito, [['ultimo', 1]]]), [['ultimo', 1, 11000, false]]]),
    });
  });
  const a = entorno.authenticatedContext('a').firestore();
  const datos = { subtotal: 11000, total: 10000, lineas: [linea], pagos: [efectivoCop(10000)],
    descuento: { tipo: 'monto', valor: 1000, monto: 1000, autorizadoPor: 'b', autorizacionId: 'descuento-autorizado' } };
  await solicitarApartado(a, 'apartado', id, id, datos);
  assert.equal(await procesar('a', 'apartado:' + id), 'confirmada_servidor');
  await setDoc(doc(a, 'usuarios', 'a', 'solicitudesVenta', carrito), {
    venta: { id: carrito, ...datos, cajaId: 'a', fecha, creada: fecha, offline: true },
    dispositivo: 'qa', version: 'prueba', orden: 2, recibida: serverTimestamp(),
  });
  assert.equal(await procesar('a', carrito), 'rechazada_conflicto');
  assert.equal((await getDocFromServer(doc(a, 'productos', 'ultimo'))).data().existencia, 1);
});

const confirmarServidor = 'confirmada_servidor';
const rechazarServidor = 'rechazada_conflicto';

function cestaApartado(id, skus) {
  const total = 11000 * skus.length;
  return { id, total, subtotal: total, lineas: skus.map(sku => ({
    sku, cantidad: 1, tramo: skus.length >= 48 ? 4 : 0,
    precioUnit: 11000, subtotal: 11000, oferta: false, descuento: 0,
    comision: skus.length >= 48 ? 1000 : 4000, reducida: false,
  })), pagos: [efectivoCop(3000)] };
}

function solicitarReverso(db, uid, que, intento, objetivoId, cajaId = null) {
  return setDoc(doc(db, 'usuarios', uid, 'solicitudesVenta', que + ':' + intento), {
    cobro: { que, refId: intento, apartadoId: que === 'cancelar' ? objetivoId : null,
      datos: { id: intento, objetivoId, cajaId, motivo: 'Reverso de control', fecha, creada: fecha, offline: true } },
    dispositivo: 'qa-2.0.1', version: 'prueba', orden: 1, recibida: serverTimestamp(),
  });
}

test('2.0.1: el reverso completo cubre reservas y liquidaciones de 248 SKU y rechaza 249 en el alta', { timeout: 90000 }, async () => {
  const skus = Array.from({ length: 248 }, (_, i) => 'reverso-' + i);
  await preparar({ skus });
  const a = entorno.authenticatedContext('a').firestore(), b = entorno.authenticatedContext('b').firestore();
  const { procesar } = servicioVentas();
  const apartado = async id => (await getDocFromServer(doc(b, 'apartados', id))).data();
  const stock = async () => (await getDocsFromServer(collection(b, 'productos'))).docs
    .filter(s => skus.includes(s.id)).map(s => s.data().existencia);
  const movimientos = async (id, motivo) => (await getDocsFromServer(query(collection(b, 'movimientos'), where('ref', '==', id))))
    .docs.map(s => s.data()).filter(m => m.motivo === motivo);

  const demasiado = cestaApartado('fuera-limite', [...skus, 'ultimo']);
  await solicitarApartado(a, 'apartado', demasiado.id, demasiado.id, demasiado);
  assert.equal(await procesar('a', 'apartado:' + demasiado.id), rechazarServidor);
  assert.ok((await stock()).every(n => n === 1));
  assert.equal(await apartado(demasiado.id), undefined);

  const reserva = cestaApartado('cancelable', skus);
  await solicitarApartado(a, 'apartado', reserva.id, reserva.id, reserva);
  assert.equal(await procesar('a', 'apartado:' + reserva.id), confirmarServidor);
  const antes = await apartado(reserva.id);
  assert.equal(antes.lineas.length, 248);
  assert.ok((await stock()).every(n => n === 0));
  await assertFails(updateDoc(doc(b, 'apartados', reserva.id), {
    estado: 'cancelado', cancelacion: { por: 'b', motivo: 'sin stock', fecha },
  }));
  await assertFails(solicitarReverso(a, 'a', 'cancelar', 'sin-permiso', reserva.id));

  // Un SKU ausente aborta el reverso entero y deja disponible un nuevo intento tras corregirlo.
  const sku = skus.at(-1);
  await entorno.withSecurityRulesDisabled(c => deleteDoc(doc(c.firestore(), 'productos', sku)));
  await solicitarReverso(b, 'b', 'cancelar', 'sin-producto', reserva.id);
  assert.equal(await procesar('b', 'cancelar:sin-producto'), rechazarServidor);
  assert.deepEqual(await apartado(reserva.id), antes);
  assert.ok((await stock()).every(n => n === 0));
  assert.equal((await movimientos(reserva.id, 'cancelación')).length, 0);
  await entorno.withSecurityRulesDisabled(c => setDoc(doc(c.firestore(), 'productos', sku), {
    existencia: 0, precios: [11000, 11000, 11000, 11000, 11000],
  }));
  await solicitarReverso(b, 'b', 'cancelar', 'restaurar', reserva.id);
  assert.deepEqual(await Promise.all([procesar('b', 'cancelar:restaurar'), procesar('b', 'cancelar:restaurar')]),
    [confirmarServidor, confirmarServidor]);
  const cancelada = await apartado(reserva.id);
  assert.deepEqual([cancelada.estado, cancelada.saldo, cancelada.abonos], ['cancelado', antes.saldo, antes.abonos]);
  assert.equal((await getDocFromServer(doc(b, 'cajas', 'a'))).data().movimientos, undefined);
  assert.ok((await stock()).every(n => n === 1));
  const reversion = await movimientos(reserva.id, 'cancelación');
  assert.deepEqual(reversion.map(m => m.sku).sort(), skus.toSorted());
  assert.ok(reversion.every(m => m.cantidad === 1));
  assert.equal((await getDocsFromServer(query(collection(b, 'eventos'), where('tipo', '==', 'apartado.cancelado')))).size, 1);

  const otra = cestaApartado('liquidable', skus);
  await solicitarApartado(a, 'apartado', otra.id, otra.id, otra);
  assert.equal(await procesar('a', 'apartado:' + otra.id), confirmarServidor);
  const id = 'venta-248', ventaRef = doc(b, 'ventas', id);
  await solicitarApartado(a, 'completar', id, otra.id, { total: otra.total, abonosPrevios: 3000,
    pagos: [efectivoCop(otra.total - 3000)], vuelto: null });
  assert.equal(await procesar('a', 'completar:' + id), confirmarServidor);
  await assertFails(updateDoc(ventaRef, { estado: 'anulada', anulacion: { por: 'b', motivo: 'sin stock', fecha } }));
  await solicitarReverso(b, 'b', 'anular', 'venta-248-control', id, 'b');
  assert.equal(await procesar('b', 'anular:venta-248-control'), confirmarServidor);
  assert.equal(await procesar('b', 'anular:venta-248-control'), confirmarServidor);
  assert.equal((await getDocFromServer(ventaRef)).data().estado, 'anulada');
  assert.equal((await apartado(otra.id)).estado, 'completado');
  assert.deepEqual((await movimientos(id, 'anulación')).map(m => m.sku).sort(), skus.toSorted());
  assert.ok((await stock()).every(n => n === 1));
  const caja = (await getDocFromServer(doc(b, 'cajas', 'a'))).data();
  assert.deepEqual(caja.movimientos.map(m => [m.tipo, m.forma, m.monto, m.ventaId]), [['salida', 'efectivo-cop', otra.total, id]]);
});

test('2.0.1: abono, liquidación y dos cancelaciones concurrentes tienen resultados compatibles', { timeout: 60000 }, async () => {
  await preparar();
  const a = entorno.authenticatedContext('a').firestore(), b = entorno.authenticatedContext('b').firestore();
  const g = entorno.authenticatedContext('g').firestore();
  const { procesar } = servicioVentas();
  const id = 'reserva-concurrente';
  await solicitarApartado(a, 'apartado', id, id, cestaApartado(id, ['ultimo']));
  assert.equal(await procesar('a', 'apartado:' + id), confirmarServidor);
  await Promise.all([
    solicitarApartado(a, 'abono', 'simultaneo', id, { pagos: [efectivoCop(1000), nequi(2000)] }),
    solicitarApartado(a, 'completar', 'liquidacion-concurrente', id,
      { total: 11000, abonosPrevios: 3000, pagos: [efectivoCop(8000)], vuelto: null }),
    solicitarReverso(b, 'b', 'cancelar', 'cancelar-b', id),
    solicitarReverso(g, 'g', 'cancelar', 'cancelar-g', id),
  ]);
  const [abono, liquidacion, cancelarB, cancelarG] = await Promise.all([
    procesar('a', 'abono:simultaneo'), procesar('a', 'completar:liquidacion-concurrente'),
    procesar('b', 'cancelar:cancelar-b'), procesar('g', 'cancelar:cancelar-g'),
  ]);
  assert.equal([liquidacion, cancelarB, cancelarG].filter(r => r === confirmarServidor).length, 1);
  const ap = (await getDocFromServer(doc(b, 'apartados', id))).data();
  const seCancelo = liquidacion === rechazarServidor;
  assert.equal(ap.estado, seCancelo ? 'cancelado' : 'completado');
  assert.deepEqual(ap.abonos.map(p => p.id), abono === confirmarServidor
    ? [id + '-0', 'simultaneo-0', 'simultaneo-1'] : [id + '-0']);
  assert.equal(ap.saldo, seCancelo ? (abono === confirmarServidor ? 5000 : 8000) : 0);
  assert.equal((await getDocFromServer(doc(b, 'ventas', 'liquidacion-concurrente'))).exists(), !seCancelo);
  assert.equal((await getDocFromServer(doc(b, 'productos', 'ultimo'))).data().existencia, seCancelo ? 1 : 0);
  assert.equal((await getDocsFromServer(query(collection(b, 'eventos'), where('tipo', '==', 'apartado.cancelado')))).size, seCancelo ? 1 : 0);
});

// El SDK de pruebas usa caché en memoria, que descarta documentos sin escucha activa.
async function mantenerEnCache(t, ref) {
  await new Promise((resolve, reject) => {
    const quitar = onSnapshot(ref, { includeMetadataChanges: true }, s => {
      if (s.exists() && !s.metadata.fromCache) resolve();
    }, reject);
    t.after(quitar);
  });
}

test('2.0.1: ventas activas y apartados desactivados conservan abono multimétodo y medios históricos', { timeout: 45000 }, async t => {
  await preparar();
  const a = entorno.authenticatedContext('a').firestore();
  const { posA, leerPendientes } = await prepararAdaptadores(t, a, null, { ventasAtomicas: true });
  const ref = doc(a, 'apartados', 'ap');
  const pago = { id: 'legado', fecha, tasas: { copPorUsd: 4000 }, pagos: [efectivoCop(3000), efectivoUsd(1)] };
  await entorno.withSecurityRulesDisabled(c => updateDoc(doc(c.firestore(), 'apartados', 'ap'), {
    saldo: 19000, abonos: [{ ...pago.pagos[0], id: 'legado-0', fecha, usuario: 'a', cajaId: 'a' }],
  }));
  await mantenerEnCache(t, ref);
  await disableNetwork(a);
  navigator.onLine = false;
  assert.deepEqual(await posA.abonarApartado('ap', pago), { ok: true, offline: true, estadoSync: 'local_pendiente' });
  assert.deepEqual(leerPendientes('a').map(p => [p.id, p.transporte]), [['legado', undefined]]);
  navigator.onLine = true;
  await enableNetwork(a);
  assert.equal(await posA.esperarSubidas(), true);
  assert.equal((await posA.abonarApartado('ap', pago)).estadoSync, confirmarServidor);
  const ap = (await getDocFromServer(ref)).data();
  assert.equal(ap.saldo, 15000);
  assert.deepEqual(ap.abonos.map(p => [p.id, p.equivalenteCop]), [['legado-0', 3000], ['legado-1', 4000]]);
  assert.equal((await getDocFromServer(doc(a, 'usuarios', 'a', 'solicitudesVenta', 'abono:legado'))).exists(), false);
});

test('2.0.1: una venta normal de 248 SKU de la cola v2.43.2 se puede anular tras apagar la activación de ventas', { timeout: 60000 }, async t => {
  const skus = Array.from({ length: 248 }, (_, i) => 'venta-grande-' + i);
  await preparar({ skus });
  const a = entorno.authenticatedContext('a').firestore(), b = entorno.authenticatedContext('b').firestore();
  const id = 'venta-oficial';
  const cesta = cestaApartado(id, skus);
  const { procesar } = servicioVentas();
  // Sobre de solicitud de v2.43.2, con el ID de venta como ID de documento.
  await setDoc(doc(a, 'usuarios', 'a', 'solicitudesVenta', id), {
    venta: { ...cesta, cajaId: 'a', fecha, creada: fecha, offline: true, pagos: [efectivoCop(cesta.total)] },
    dispositivo: 'qa-antigua', version: 'v2.43.2', orden: 1, recibida: serverTimestamp(),
  });
  assert.equal(await procesar('a', id), confirmarServidor);
  await entorno.withSecurityRulesDisabled(c => updateDoc(doc(c.firestore(), 'cajas', 'a'), { estado: 'cerrada' }));
  const { posB, abrir, esperarSesion, leerPendientes } = await prepararAdaptadores(t, a, b);
  const ref = doc(b, 'ventas', id);
  await mantenerEnCache(t, ref);
  await disableNetwork(b);
  navigator.onLine = false;
  assert.deepEqual(await posB.anularVenta(id, 'Control sin red'), { ok: true, offline: true, estadoSync: 'local_pendiente' });
  const [pendiente] = leerPendientes('b');
  assert.equal(pendiente.datos.objetivoId, id);
  assert.equal(pendiente.datos.cajaId, 'b');
  const reabierto = abrir('b', { ventasAtomicas: false, apartadosAtomicos: false });
  await esperarSesion(reabierto);
  assert.equal((await reabierto.anularVenta(id, 'Control sin red')).estadoSync, 'local_pendiente');
  assert.deepEqual(leerPendientes('b'), [pendiente]);

  await enableNetwork(b);
  navigator.onLine = true;
  const que = 'anular:' + pendiente.id;
  const fin = new Promise((resolve, reject) => {
    const parar = onSnapshot(doc(b, 'usuarios', 'b', 'solicitudesVenta', que), { includeMetadataChanges: true }, s => {
      if (s.exists() && !s.metadata.hasPendingWrites) { parar(); procesar('b', que).then(resolve, reject); }
    }, reject);
    t.after(parar);
  });
  assert.deepEqual(await Promise.all([reabierto.verificarCobro(pendiente), fin]), [confirmarServidor, confirmarServidor]);
  assert.deepEqual(leerPendientes('b'), []);
  assert.equal((await getDocFromServer(ref)).data().estado, 'anulada');
  const productos = await getDocsFromServer(collection(b, 'productos'));
  assert.ok(productos.docs.every(p => p.data().existencia === 1));
  assert.equal((await getDocFromServer(doc(b, 'cajas', 'a'))).data().movimientos, undefined);
  const caja = (await getDocFromServer(doc(b, 'cajas', 'b'))).data();
  assert.deepEqual(caja.movimientos.map(m => [m.ventaId, m.monto]), [[id, cesta.total]]);
});

test('2.0.1: el pendiente de apartado conserva su transporte y no bloquea la cola de ventas al revertir opciones', { timeout: 45000 }, async t => {
  await preparar();
  const a = entorno.authenticatedContext('a').firestore();
  const { posA, abrir, esperarSesion, leerPendientes } = await prepararAdaptadores(t, a, null,
    { ventasAtomicas: true, apartadosAtomicos: true });
  await mantenerEnCache(t, doc(a, 'apartados', 'ap'));
  await disableNetwork(a);
  navigator.onLine = false;
  const abono = { id: 'ap-primero', fecha, pagos: [efectivoCop(3000), nequi(4000)], tasas: {} };
  const cesta = cestaApartado('venta-siguiente', ['ultimo']);
  assert.equal((await posA.abonarApartado('ap', abono)).estadoSync, 'local_pendiente');
  assert.equal((await posA.guardarVenta({ ...cesta, fecha, pagos: [efectivoCop(cesta.total)] })).estadoSync, 'local_pendiente');
  const reabierto = abrir('a', { ventasAtomicas: false, apartadosAtomicos: false });
  await esperarSesion(reabierto);
  assert.equal((await reabierto.abonarApartado('ap', abono)).estadoSync, 'local_pendiente');
  const [pAbono, pVenta] = leerPendientes('a');
  assert.deepEqual([pAbono.id, pAbono.transporte, pVenta.id, pVenta.transporte],
    ['ap-primero', 'apartado-procesado-v1', 'venta-siguiente', 'venta-procesada-v1']);
  assert.equal(localStorage.getItem('pos-cobro-a:abono:' + abono.id), null);

  await enableNetwork(a);
  navigator.onLine = true;
  const { procesar } = servicioVentas();
  const solicitud = id => doc(a, 'usuarios', 'a', 'solicitudesVenta', id);
  const procesarCuandoLlegue = id => new Promise((resolve, reject) => {
    const parar = onSnapshot(solicitud(id), { includeMetadataChanges: true }, s => {
      if (s.exists() && !s.metadata.hasPendingWrites) { parar(); procesar('a', id).then(resolve, reject); }
    }, reject);
    t.after(parar);
  });
  // Una solicitud de apartado sin respuesta no impide confirmar la venta.
  assert.equal(await reabierto.verificarCobro(pAbono), null);
  assert.equal((await getDocFromServer(solicitud('abono:' + abono.id))).exists(), true);
  assert.deepEqual(await Promise.all([reabierto.verificarCobro(pVenta), procesarCuandoLlegue(cesta.id)]),
    [confirmarServidor, confirmarServidor]);
  assert.deepEqual(leerPendientes('a').map(p => p.id), [abono.id]);
  assert.deepEqual(await Promise.all([reabierto.verificarCobro(pAbono), procesarCuandoLlegue('abono:' + abono.id)]),
    [confirmarServidor, confirmarServidor]);
  assert.deepEqual(leerPendientes('a'), []);
  assert.equal((await getDocFromServer(doc(a, 'apartados', 'ap'))).data().saldo, 15000);
});

for (const que of ['abono', 'completar', 'abono histórico']) {
  test('ESC-008/012: ' + que + ' nuevo sobre reserva protegida con opciones apagadas', { timeout: 45000 }, async t => {
    await preparar();
    await entorno.withSecurityRulesDisabled(c =>
      setDoc(doc(c.firestore(), 'ajustes', 'tasas'), { copPorUsd: 4000 }));
    const a = entorno.authenticatedContext('a').firestore();
    const b = entorno.authenticatedContext('b').firestore();
    const { procesar } = servicioVentas();
    const reserva = cestaApartado('protegido', ['ultimo']);
    await solicitarApartado(a, 'apartado', reserva.id, reserva.id, reserva);
    assert.equal(await procesar('a', 'apartado:' + reserva.id), confirmarServidor);
    const { posA, abrir, esperarSesion, leerPendientes } = await prepararAdaptadores(t, a, null);
    const apartado = doc(a, 'apartados', reserva.id);
    await mantenerEnCache(t, apartado);
    const anterior = (await getDocFromServer(apartado)).data();
    assert.deepEqual([anterior.procesado, anterior.saldo], [true, 8000]);
    const caja = doc(b, 'cajas', 'a');
    const cajaAnterior = (await getDocFromServer(caja)).data();
    const completar = que === 'completar';
    const comprobante = completar
      ? { ...reserva, id: 'nuevo', fecha, abonosPrevios: 3000, pagos: [efectivoCop(4000), efectivoUsd(1)], vuelto: null, tasas: { copPorUsd: 4000 } }
      : que === 'abono'
        ? { id: 'nuevo', fecha, pagos: [nequi(1000), efectivoUsd(1)], tasas: { copPorUsd: 4000 } }
        : { id: 'nuevo', fecha, ...efectivoCop(5000) };
    const operar = pos => completar ? pos.completarApartado(reserva.id, comprobante) : pos.abonarApartado(reserva.id, comprobante);
    const operacion = (completar ? 'completar' : 'abono') + ':' + comprobante.id;

    await disableNetwork(a);
    let sinRed = true;
    t.after(() => sinRed ? enableNetwork(a) : undefined);
    navigator.onLine = false;
    assert.equal((await operar(posA)).estadoSync, 'local_pendiente');
    const [p] = leerPendientes('a');
    assert.deepEqual([p.id, p.transporte, p.apartadoId, p.uid, p.proyecto, p.datos.cajaId, p.datos.fecha],
      [comprobante.id, 'apartado-procesado-v1', reserva.id, 'a', proyecto, 'a', fecha]);
    const reabierto = abrir('a');
    await esperarSesion(reabierto);
    assert.equal((await operar(reabierto)).estadoSync, 'local_pendiente');
    assert.deepEqual(leerPendientes('a'), [p]);
    assert.deepEqual((await getDocFromServer(doc(b, 'apartados', reserva.id))).data(), anterior);
    assert.equal((await getDocFromServer(doc(b, 'ventas', comprobante.id))).exists(), false);

    await enableNetwork(a);
    sinRed = false;
    navigator.onLine = true;
    const solicitud = doc(a, 'usuarios', 'a', 'solicitudesVenta', operacion);
    const entregada = new Promise((resolve, reject) => {
      const parar = onSnapshot(solicitud, { includeMetadataChanges: true }, s => {
        if (s.exists() && !s.metadata.hasPendingWrites) { parar(); procesar('a', operacion).then(resolve, reject); }
      }, reject);
      t.after(parar);
    });
    assert.deepEqual(await Promise.all([reabierto.verificarCobro(p), entregada]), [confirmarServidor, confirmarServidor]);
    assert.equal(await procesar('a', operacion), confirmarServidor);
    assert.equal((await operar(reabierto)).estadoSync, confirmarServidor);
    assert.deepEqual(leerPendientes('a'), []);
    const final = (await getDocFromServer(apartado)).data();
    const ventas = (await getDocsFromServer(collection(b, 'ventas'))).docs.map(s => s.data());
    assert.deepEqual(final.abonos.slice(0, 1), anterior.abonos);
    if (completar) {
      assert.deepEqual([final.estado, final.saldo, final.ventaId, final.abonos.length], ['completado', 0, comprobante.id, 1]);
      assert.deepEqual(ventas.map(v => [v.id, v.desdeApartado, v.cajaId, v.abonosPrevios, v.pagos, v.tasas.copPorUsd, v.reversoProcesado]),
        [[comprobante.id, reserva.id, 'a', 3000, comprobante.pagos, 4000, true]]);
    } else {
      assert.deepEqual([final.estado, final.saldo, final.ultimoAbono, ventas.length], ['pendiente', 3000, operacion, 0]);
      const pagos = comprobante.pagos || [efectivoCop(5000)];
      assert.deepEqual(final.abonos.slice(1).map(({ operacionId, cajaId, forma, monto, equivalenteCop, tasas }) =>
        [operacionId, cajaId, forma, monto, equivalenteCop, tasas.copPorUsd]),
      pagos.map(pago => [operacion, 'a', pago.forma, pago.monto, pago.equivalenteCop, comprobante.tasas?.copPorUsd ?? null]));
    }
    const { esperadoCaja } = await import('../../js/nucleo/caja.js');
    assert.deepEqual(esperadoCaja(cajaAnterior, ventas, final.abonos, []), completar
      ? { 'efectivo-cop': 7000, 'efectivo-usd': 1 }
      : que === 'abono' ? { 'efectivo-cop': 3000, 'transferencia-cop': 1000, 'efectivo-usd': 1 } : { 'efectivo-cop': 8000 });
    assert.deepEqual((await getDocFromServer(caja)).data(), cajaAnterior);
    assert.equal((await getDocFromServer(doc(b, 'productos', 'ultimo'))).data().existencia, 0);
    const movimientos = await getDocsFromServer(collection(b, 'movimientos'));
    assert.deepEqual(movimientos.docs.map(s => [s.data().cantidad, s.data().ref]), [[-1, reserva.id]]);
  });
}

test('ESC-012/103: un reverso histórico conserva stock y caja en servidor hasta que se confirma', { timeout: 45000 }, async t => {
  await preparar({ skus: ['reserva-directa'] });
  const a = entorno.authenticatedContext('a').firestore(), b = entorno.authenticatedContext('b').firestore();
  const { posA, posB, leerPendientes } = await prepararAdaptadores(t, a, b);
  const venta = cestaApartado('venta-directa', ['ultimo']);
  const reserva = cestaApartado('ap-directo', ['reserva-directa']);
  assert.equal((await posA.guardarVenta({ ...venta, fecha, pagos: [efectivoCop(venta.total)] })).estadoSync, confirmarServidor);
  assert.equal((await posA.guardarApartado({ ...reserva, fecha, abonos: reserva.pagos })).estadoSync, confirmarServidor);

  await mantenerEnCache(t, doc(b, 'cajas', 'a'));
  const vistos = {};
  for (const [coleccion, id] of [['ventas', venta.id], ['apartados', reserva.id]]) {
    await new Promise(resolve => {
      t.after(posB.escuchar(coleccion, lista => {
        const actual = lista.find(d => d.id === id);
        if (actual) { vistos[coleccion] = actual; resolve(); }
      }));
    });
  }

  await disableNetwork(b);
  let sinRed = true;
  t.after(() => sinRed ? enableNetwork(b) : undefined);
  navigator.onLine = false;
  assert.deepEqual(await posB.anularVenta(venta.id, 'Control sin red'), { ok: true, offline: true });
  assert.deepEqual(await posB.cancelarApartado(reserva.id, 'Control sin red'), { ok: true, offline: true });
  assert.deepEqual([vistos.ventas.pendienteLocal, vistos.apartados.pendienteLocal], [true, true]);
  const leer = (col, id) => getDocFromServer(doc(a, col, id)).then(s => s.data());
  assert.deepEqual([(await leer('ventas', venta.id)).estado, (await leer('apartados', reserva.id)).estado], ['ok', 'pendiente']);
  assert.equal((await leer('cajas', 'a')).movimientos, undefined);
  assert.equal((await leer('productos', 'ultimo')).existencia, 0);
  assert.equal((await leer('productos', 'reserva-directa')).existencia, 0);

  navigator.onLine = true;
  await enableNetwork(b);
  sinRed = false;
  assert.equal(await posB.esperarSubidas(), true);
  const estado = async (col, id) => {
    let parar;
    try {
      return await new Promise(resolve => {
        parar = posB.escuchar(col, lista => {
          const actual = lista.find(d => d.id === id);
          if (actual && !actual.pendienteLocal) resolve(actual);
        });
        t.after(parar);
      });
    } finally { parar?.(); }
  };
  const [v, ap] = await Promise.all([estado('ventas', venta.id), estado('apartados', reserva.id)]);
  assert.deepEqual([v.estado, ap.estado, ap.saldo], ['anulada', 'cancelado', 8000]);
  assert.deepEqual(ap.abonos.map(p => [p.monto, p.cajaId]), [[3000, 'a']]);
  assert.deepEqual((await leer('cajas', 'a')).movimientos.map(m => [m.tipo, m.forma, m.monto]), [['salida', 'efectivo-cop', 11000]]);
  assert.equal((await leer('productos', 'ultimo')).existencia, 1);
  assert.equal((await leer('productos', 'reserva-directa')).existencia, 1);
  assert.deepEqual(leerPendientes('b'), []);
});

test('ESC-012/104: dos reversos pequeños ya encolados conservan transporte e ID al apagar opciones', { timeout: 45000 }, async t => {
  await preparar({ skus: ['reserva-en-cola'] });
  const a = entorno.authenticatedContext('a').firestore(), b = entorno.authenticatedContext('b').firestore();
  const { posA, abrir, esperarSesion, leerPendientes } = await prepararAdaptadores(t, a, b);
  const venta = cestaApartado('venta-en-cola', ['ultimo']);
  const reserva = cestaApartado('ap-en-cola', ['reserva-en-cola']);
  assert.equal((await posA.guardarVenta({ ...venta, fecha, pagos: [efectivoCop(venta.total)] })).estadoSync, confirmarServidor);
  assert.equal((await posA.guardarApartado({ ...reserva, fecha, abonos: reserva.pagos })).estadoSync, confirmarServidor);
  const ventaRef = doc(b, 'ventas', venta.id), reservaRef = doc(b, 'apartados', reserva.id);
  await Promise.all([mantenerEnCache(t, ventaRef), mantenerEnCache(t, reservaRef)]);
  const activado = abrir('b', { ventasAtomicas: true, apartadosAtomicos: true });
  await esperarSesion(activado);
  await disableNetwork(b);
  let sinRed = true;
  t.after(() => sinRed ? enableNetwork(b) : undefined);
  navigator.onLine = false;
  assert.equal((await activado.anularVenta(venta.id, 'Motivo original')).estadoSync, 'local_pendiente');
  assert.equal((await activado.cancelarApartado(reserva.id, 'Motivo original')).estadoSync, 'local_pendiente');
  const cola = leerPendientes('b');
  assert.deepEqual(cola.map(p => [p.que, p.transporte, p.datos.objetivoId]), [
    ['anular', 'anulacion-procesada-v1', venta.id], ['cancelar', 'apartado-procesado-v1', reserva.id],
  ]);

  const reabierto = abrir('b');
  await esperarSesion(reabierto);
  assert.equal((await reabierto.anularVenta(venta.id, 'Reintento')).estadoSync, 'local_pendiente');
  assert.equal((await reabierto.cancelarApartado(reserva.id, 'Reintento')).estadoSync, 'local_pendiente');
  assert.deepEqual(leerPendientes('b'), cola);
  assert.equal((await reabierto.obtener('ventas', venta.id)).estado, 'ok');
  assert.equal((await reabierto.obtener('apartados', reserva.id)).estado, 'pendiente');

  await enableNetwork(b);
  sinRed = false;
  navigator.onLine = true;
  const { procesar } = servicioVentas();
  for (const p of cola) {
    const id = p.que + ':' + p.id;
    const recepcion = new Promise((resolve, reject) => {
      const parar = onSnapshot(doc(b, 'usuarios', 'b', 'solicitudesVenta', id), { includeMetadataChanges: true }, s => {
        if (s.exists() && !s.metadata.hasPendingWrites) { parar(); procesar('b', id).then(resolve, reject); }
      }, reject);
      t.after(parar);
    });
    assert.deepEqual(await Promise.all([reabierto.verificarCobro(p), recepcion]), [confirmarServidor, confirmarServidor]);
    assert.equal(await procesar('b', id), confirmarServidor);
  }
  assert.deepEqual(leerPendientes('b'), []);
  assert.equal((await getDocFromServer(ventaRef)).data().anulacion.motivo, 'Motivo original');
  const ap = (await getDocFromServer(reservaRef)).data();
  assert.deepEqual([ap.cancelacion.motivo, ap.saldo, ap.abonos.length], ['Motivo original', 8000, 1]);
  const caja = (await getDocFromServer(doc(b, 'cajas', 'a'))).data();
  assert.deepEqual(caja.movimientos.map(m => [m.ventaId, m.forma, m.monto]), [[venta.id, 'efectivo-cop', 11000]]);
  for (const sku of ['ultimo', 'reserva-en-cola']) assert.equal((await getDocFromServer(doc(b, 'productos', sku))).data().existencia, 1);
});

test('ESC-012/049/101/103/104: anular sin caja original en caché', { timeout: 90000 }, async t => {
  const destinos = ['original', 'alternativa', 'conflicto'];
  await preparar({ skus: destinos });
  const a = entorno.authenticatedContext('a').firestore(), b = entorno.authenticatedContext('b').firestore();
  const auditor = entorno.authenticatedContext('g').firestore();
  const { posA, posB, abrir, esperarSesion, leerPendientes, revisarPendientes } = await prepararAdaptadores(t, a, b);
  const leer = (col, id) => getDocFromServer(doc(auditor, col, id)).then(s => s.data());
  const ventas = new Map();
  for (const destino of destinos) {
    const venta = { ...cestaApartado('caja-sin-cache-' + destino, [destino]), fecha, pagos: [efectivoCop(9000), efectivoUsd(1)],
      tasas: { copPorUsd: 4000 }, vuelto: { partes: [efectivoCop(2000)], equivalenteCop: 2000 } };
    assert.equal((await posA.guardarVenta(venta)).estadoSync, confirmarServidor);
    ventas.set(destino, venta);
  }
  await mantenerEnCache(t, doc(b, 'cajas', 'b'));

  for (const destino of destinos) await t.test(destino, async t => {
    const venta = ventas.get(destino);
    const ventaEnB = doc(b, 'ventas', venta.id);
    await mantenerEnCache(t, ventaEnB);
    const comprobante = await leer('ventas', venta.id);
    assert.equal(comprobante.cajaId, 'a');
    const cajasAntes = new Map();
    for (const id of ['a', 'b']) cajasAntes.set(id, (await leer('cajas', id)).movimientos || []);

    await disableNetwork(b);
    let desconectado = true;
    t.after(() => desconectado ? enableNetwork(b) : undefined);
    navigator.onLine = false;
    assert.equal(await posB.obtener('cajas', 'a'), null);
    assert.equal((await posB.obtener('cajas', 'b')).estado, 'abierta');

    const resultado = await posB.anularVenta(venta.id, 'Motivo original');
    assert.deepEqual((await posB.obtener('cajas', 'b')).movimientos || [], cajasAntes.get('b'), 'Un fallo de caché no debe imputar el reverso a la caja local');
    assert.deepEqual(resultado, { ok: true, offline: true, estadoSync: 'local_pendiente' });
    const [pendiente] = leerPendientes('b');
    assert.deepEqual([pendiente.que, pendiente.transporte, pendiente.uid, pendiente.proyecto,
      pendiente.datos.objetivoId, pendiente.datos.cajaId, pendiente.datos.motivo, pendiente.datos.offline],
    ['anular', 'anulacion-procesada-v1', 'b', proyecto, venta.id, 'b', 'Motivo original', true]);
    const reabierto = abrir('b');
    const sesion = await esperarSesion(reabierto);
    assert.deepEqual(await reabierto.anularVenta(venta.id, 'Motivo de reintento'), resultado);
    assert.deepEqual(leerPendientes('b'), [pendiente]);
    assert.equal((await reabierto.obtener('ventas', venta.id)).estado, 'ok');
    assert.equal((await leer('ventas', venta.id)).estado, 'ok');
    assert.equal((await leer('productos', destino)).existencia, 0);
    for (const id of ['a', 'b']) assert.deepEqual((await leer('cajas', id)).movimientos || [], cajasAntes.get(id));

    // El servidor ve el estado al procesar, que puede haber cambiado durante la desconexión.
    if (destino !== 'original') await entorno.withSecurityRulesDisabled(async c => {
      const db = c.firestore();
      await updateDoc(doc(db, 'cajas', 'a'), { estado: 'cerrada' });
      if (destino === 'conflicto') await updateDoc(doc(db, 'cajas', 'b'), { estado: 'cerrada' });
    });
    await enableNetwork(b);
    desconectado = false;
    navigator.onLine = true;
    const ref = 'anular:' + pendiente.id;
    const { procesar } = servicioVentas();
    const recepcion = new Promise((resolve, reject) => {
      const parar = onSnapshot(doc(b, 'usuarios', 'b', 'solicitudesVenta', ref), { includeMetadataChanges: true }, s => {
        if (s.exists() && !s.metadata.hasPendingWrites) { parar(); procesar('b', ref).then(resolve, reject); }
      }, reject);
      t.after(parar);
    });
    const esperado = destino === 'conflicto' ? rechazarServidor : confirmarServidor;
    const conciliacion = revisarPendientes({ sesion, almacen: reabierto });
    assert.equal(await recepcion, esperado);
    await conciliacion;
    assert.equal(await procesar('b', ref), esperado);
    assert.deepEqual(leerPendientes('b'), []);

    const marca = (await getDocFromServer(doc(b, 'usuarios', 'b', 'operacionesCobro', ref))).data();
    assert.equal(marca.estadoSync, esperado);
    const final = await leer('ventas', venta.id);
    assert.deepEqual([final.pagos, final.tasas, final.vuelto, final.cajaId],
      [comprobante.pagos, comprobante.tasas, comprobante.vuelto, 'a']);
    const aplicada = destino !== 'conflicto';
    assert.equal(final.estado, aplicada ? 'anulada' : 'ok');
    assert.equal(final.anulacion?.motivo, aplicada ? 'Motivo original' : undefined);
    assert.equal((await leer('productos', destino)).existencia, aplicada ? 1 : 0);
    const inventario = await getDocsFromServer(query(collection(auditor, 'movimientos'), where('ref', '==', venta.id)));
    assert.deepEqual(inventario.docs.map(s => s.data().cantidad).sort(), aplicada ? [-1, 1] : [-1]);
    const eventos = await getDocsFromServer(query(collection(auditor, 'eventos'), where('tipo', '==', 'venta.anulada')));
    assert.equal(eventos.docs.filter(s => s.data().ref.id === venta.id).length, aplicada ? 1 : 0);
    if (!aplicada) {
      const conflicto = await leer('conflictos', marca.conflictoId);
      assert.deepEqual([conflicto.motivo, conflicto.uid, conflicto.datos], ['caja', 'b', pendiente.datos]);
    }
    for (const id of ['a', 'b']) {
      const caja = await leer('cajas', id);
      const destinoId = destino === 'original' ? 'a' : destino === 'alternativa' ? 'b' : null;
      const previos = cajasAntes.get(id), movimientos = caja.movimientos || [];
      assert.deepEqual(movimientos.slice(0, previos.length), previos);
      assert.deepEqual(movimientos.slice(previos.length).map(m => [m.tipo, m.forma, m.monto, m.ventaId]),
        id === destinoId ? [['salida', 'efectivo-cop', 7000, venta.id], ['salida', 'efectivo-usd', 1, venta.id]] : []);
    }
  });
});

// Matriz de corte del SHA aprobado. Se ejecuta aparte para hacer visible el
// posible fallo de caja con caché obsoleta sin convertirlo en un éxito esperado.
test('QA 2.0.1 · estado de caja original cambia durante la desconexión', {
  skip: process.env.POS_QA_ESTADO_CAJA !== '1', timeout: 90000,
}, async t => {
  const casos = [];
  for (const activado of [false, true]) {
    for (const enCache of ['cerrada', 'abierta']) {
      casos.push({ activado, enCache, sku: 'deriva-' + enCache + '-' + String(activado) });
    }
  }
  await preparar({ skus: casos.map(caso => caso.sku) });
  const a = entorno.authenticatedContext('a').firestore(), b = entorno.authenticatedContext('b').firestore();
  const g = entorno.authenticatedContext('g').firestore();
  const { posA, abrir, esperarSesion, leerPendientes } = await prepararAdaptadores(t, a, b);
  const leer = (col, id) => getDocFromServer(doc(g, col, id)).then(s => s.data());
  const prepararEstado = estado => entorno.withSecurityRulesDisabled(c =>
    updateDoc(doc(c.firestore(), 'cajas', 'a'), { estado }));
  for (const { sku } of casos) {
    const cesta = cestaApartado(sku, [sku]);
    const venta = { ...cesta, fecha, pagos: [efectivoCop(9000), efectivoUsd(1)],
      tasas: { copPorUsd: 4000 }, vuelto: { partes: [efectivoCop(2000)], equivalenteCop: 2000 } };
    assert.equal((await posA.guardarVenta(venta)).estadoSync, confirmarServidor);
  }

  for (const { activado, enCache, sku } of casos) {
    const servidor = enCache === 'abierta' ? 'cerrada' : 'abierta';
    const modo = activado ? 'activos' : 'apagados';
    await t.test(modo + ' · ' + enCache + ' → ' + servidor, async t => {
      const pos = abrir('b', { ventasAtomicas: activado, apartadosAtomicos: activado });
      await esperarSesion(pos);
      await prepararEstado(enCache);
      const cajaOriginal = doc(b, 'cajas', 'a');
      await mantenerEnCache(t, cajaOriginal);
      await mantenerEnCache(t, doc(b, 'ventas', sku));
      assert.equal((await getDocFromServer(cajaOriginal)).data().estado, enCache);
      const cajas = ['a', 'b'];
      const movimientosAntes = await Promise.all(cajas.map(async id => (await leer('cajas', id)).movimientos || []));
      await disableNetwork(b);
      let desconectada = true;
      t.after(() => desconectada ? enableNetwork(b) : undefined);
      navigator.onLine = false;
      await prepararEstado(servidor);
      assert.equal((await leer('cajas', 'a')).estado, servidor);
      assert.equal((await pos.obtener('cajas', 'a')).estado, enCache);
      const resultado = await pos.anularVenta(sku, 'Cambio de caja QA');
      assert.equal(resultado.ok && resultado.offline, true);
      assert.equal((await leer('ventas', sku)).estado, 'ok');
      assert.equal((await leer('productos', sku)).existencia, 0);
      await enableNetwork(b);
      desconectada = false;
      navigator.onLine = true;
      assert.equal(await pos.esperarSubidas(), true);

      if (activado) {
        const [pendiente] = leerPendientes('b');
        const ref = 'anular:' + pendiente.id;
        const { procesar } = servicioVentas();
        const entrega = new Promise((resolve, reject) => {
          const parar = onSnapshot(doc(b, 'usuarios', 'b', 'solicitudesVenta', ref), { includeMetadataChanges: true }, s => {
            if (s.exists() && !s.metadata.hasPendingWrites) { parar(); procesar('b', ref).then(resolve, reject); }
          }, reject);
          t.after(parar);
        });
        assert.deepEqual(await Promise.all([pos.verificarCobro(pendiente), entrega]), [confirmarServidor, confirmarServidor]);
        assert.deepEqual(leerPendientes('b'), []);
      }
      const deltas = {};
      for (const [i, id] of cajas.entries()) {
        const movimientos = (await leer('cajas', id)).movimientos || [];
        assert.deepEqual(movimientos.slice(0, movimientosAntes[i].length), movimientosAntes[i]);
        deltas[id] = movimientos.slice(movimientosAntes[i].length).map(m => [m.tipo, m.forma, m.monto]);
      }
      const aplicado = activado || servidor === 'abierta';
      assert.equal((await leer('ventas', sku)).estado, aplicado ? 'anulada' : 'ok');
      assert.equal((await leer('productos', sku)).existencia, aplicado ? 1 : 0);
      const neto = [['salida', 'efectivo-cop', 7000], ['salida', 'efectivo-usd', 1]];
      assert.deepEqual(deltas, {
        a: aplicado && servidor === 'abierta' ? neto : [],
        b: aplicado && servidor === 'cerrada' ? neto : [],
      }, 'La devolución debe cuadrar con la caja vigente en servidor');
    });
  }
});
