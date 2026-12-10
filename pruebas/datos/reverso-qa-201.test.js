import assert from 'node:assert/strict';
import { test } from 'node:test';
import herramienta from '../../scripts/comprobar-reverso-qa-201.cjs';

const { comprobar } = herramienta;
const antes = {
  proyecto: 'pos-qa-control-201', ventaId: 'venta-qa', sku: 'qa-201-win-activos-reapertura',
  venta: { estado: 'ok', cajaId: 'a', pagos: [{ forma: 'efectivo-cop', monto: 9000 }, { forma: 'efectivo-usd', monto: 1 }],
    tasas: { copPorUsd: 4000 }, vuelto: { partes: [{ forma: 'efectivo-cop', monto: 2000 }] } },
  cajas: { original: { id: 'a', estado: 'abierta', movimientos: [] }, alternativa: { id: 'b', estado: 'abierta', movimientos: [] } },
  existencia: 0, reposiciones: 0, eventosAnulacion: 0,
};
const salidas = [{ tipo: 'salida', forma: 'efectivo-cop', monto: 7000, ventaId: 'venta-qa' }, { tipo: 'salida', forma: 'efectivo-usd', monto: 1, ventaId: 'venta-qa' }];
const confirmada = () => {
  const datos = structuredClone(antes);
  datos.venta.estado = 'anulada';
  datos.existencia = datos.reposiciones = datos.eventosAnulacion = 1;
  datos.marca = { que: 'anular', refId: 'intento-qa', estadoSync: 'confirmada_servidor' };
  return datos;
};

test('reconcilia la caja original o la alternativa elegible y detecta una imputación incorrecta o duplicada', () => {
  const original = confirmada();
  original.cajas.original.movimientos = [...salidas];
  assert.equal(comprobar(antes, original, 'original').resultado, 'PASA');

  const alternativa = confirmada();
  alternativa.cajas.alternativa.movimientos = [...salidas];
  assert.throws(() => comprobar(antes, alternativa, 'original'), /Movimientos incorrectos/);
  assert.throws(() => comprobar(antes, alternativa, 'alternativa'));
  alternativa.cajas.original.estado = 'cerrada';
  assert.equal(comprobar(antes, alternativa, 'alternativa').resultado, 'PASA');

  original.cajas.original.movimientos.push(...salidas);
  assert.throws(() => comprobar(antes, original, 'original'), /Movimientos incorrectos/);
});

test('el rechazo y el conflicto requieren conservar la venta, las existencias y las cajas', () => {
  const despues = structuredClone(antes);
  despues.cajas.original.estado = 'cerrada';
  assert.equal(comprobar(antes, despues, 'rechazo-directo').resultado, 'PASA');
  assert.throws(() => comprobar(antes, despues, 'conflicto'));
  despues.marca = { que: 'anular', refId: 'intento-qa', estadoSync: 'rechazada_conflicto', conflictoId: 'conflicto-qa' };
  despues.conflicto = { id: 'conflicto-qa', refId: 'intento-qa', motivo: 'caja', datos: { objetivoId: 'venta-qa' } };
  assert.equal(comprobar(antes, despues, 'conflicto').resultado, 'PASA');
  despues.existencia++;
  assert.throws(() => comprobar(antes, despues, 'conflicto'));
  assert.throws(() => comprobar({ ...antes, proyecto: 'punto-de-venta-comic-shop' }, despues, 'conflicto'), /QA separado/);
});
