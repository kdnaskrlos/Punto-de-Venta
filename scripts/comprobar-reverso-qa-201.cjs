// Verifica dos capturas JSON de QA sin acceder a Firebase.
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');

function comprobar(antes, despues, esperado) {
  assert.ok(['original', 'alternativa', 'conflicto', 'rechazo-directo'].includes(esperado), 'Indica un resultado esperado válido');
  assert.match(antes.proyecto, /^pos-qa-[a-z0-9-]{3,22}[a-z0-9]$/, 'Se requiere un proyecto QA separado');
  for (const clave of ['proyecto', 'ventaId', 'sku']) {
    assert.ok(antes[clave], 'Falta ' + clave);
    assert.equal(despues[clave], antes[clave]);
  }
  assert.equal(antes.venta.estado, 'ok');
  assert.equal(antes.venta.cajaId, antes.cajas.original.id);
  const porMedio = pagos => pagos.map(p => [p.forma, p.monto]).sort();
  assert.deepEqual(porMedio(antes.venta.pagos), [['efectivo-cop', 9000], ['efectivo-usd', 1]]);
  assert.equal(antes.venta.tasas.copPorUsd, 4000);
  assert.deepEqual(porMedio(antes.venta.vuelto.partes || [antes.venta.vuelto]), [['efectivo-cop', 2000]]);
  assert.ok(antes.cajas.original.id && antes.cajas.alternativa.id);
  assert.notEqual(antes.cajas.original.id, antes.cajas.alternativa.id);
  assert.ok(Number.isSafeInteger(antes.existencia) && antes.existencia >= 0);
  assert.equal(antes.reposiciones, 0);
  assert.equal(antes.eventosAnulacion, 0);

  const aplicada = esperado === 'original' || esperado === 'alternativa';
  const delta = Number(aplicada);
  assert.equal(despues.venta.estado, aplicada ? 'anulada' : 'ok');
  for (const clave of ['cajaId', 'pagos', 'tasas', 'vuelto', 'desdeApartado']) {
    assert.deepEqual(despues.venta[clave], antes.venta[clave], 'Cambió el comprobante en ' + clave);
  }
  assert.equal(despues.existencia, antes.existencia + delta);
  assert.equal(despues.reposiciones, delta);
  assert.equal(despues.eventosAnulacion, delta);
  const neto = [['salida', 'efectivo-cop', 7000], ['salida', 'efectivo-usd', 1]];
  for (const nombre of ['original', 'alternativa']) {
    const inicial = antes.cajas[nombre], final = despues.cajas[nombre];
    assert.equal(final.id, inicial.id);
    assert.deepEqual(final.movimientos.slice(0, inicial.movimientos.length), inicial.movimientos);
    const nuevos = final.movimientos.slice(inicial.movimientos.length);
    assert.deepEqual(nuevos.map(m => [m.tipo, m.forma, m.monto]),
      esperado === nombre ? neto : [], 'Movimientos incorrectos en caja ' + nombre);
    for (const movimiento of nuevos) assert.equal(movimiento.ventaId, antes.ventaId);
  }
  if (esperado === 'original') assert.equal(despues.cajas.original.estado, 'abierta');
  if (esperado === 'alternativa') {
    assert.equal(despues.cajas.original.estado, 'cerrada');
    assert.equal(despues.cajas.alternativa.estado, 'abierta');
  }
  if (esperado === 'rechazo-directo') {
    assert.equal(despues.cajas.original.estado, 'cerrada');
    assert.equal(despues.marca ?? null, null);
  }
  if (esperado === 'conflicto') {
    assert.equal(despues.marca?.estadoSync, 'rechazada_conflicto');
    assert.ok(despues.marca.conflictoId);
    assert.equal(despues.conflicto?.id, despues.marca.conflictoId);
    assert.equal(despues.conflicto?.motivo, 'caja');
    assert.equal(despues.conflicto?.datos?.objetivoId, antes.ventaId);
    assert.equal(despues.conflicto.refId, despues.marca.refId);
  }
  if (aplicada) assert.equal(despues.marca?.estadoSync, 'confirmada_servidor');
  if (aplicada || esperado === 'conflicto') {
    assert.equal(despues.marca.que, 'anular');
    assert.ok(despues.marca.refId);
  }
  return { resultado: 'PASA', proyecto: antes.proyecto, ventaId: antes.ventaId, esperado };
}

if (require.main === module) {
  const [, , antes, despues, esperado, ...resto] = process.argv;
  if (!antes || !despues || !esperado || resto.length) {
    throw new Error('Uso: node scripts/comprobar-reverso-qa-201.cjs ANTES.json DESPUES.json original|alternativa|conflicto|rechazo-directo');
  }
  const leer = ruta => JSON.parse(readFileSync(ruta, 'utf8'));
  console.log(JSON.stringify(comprobar(leer(antes), leer(despues), esperado)));
}

module.exports = { comprobar };
