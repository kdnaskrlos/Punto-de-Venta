const { createHash } = require('node:crypto');
const { FieldValue } = require('firebase-admin/firestore');
const { cantidadesLineas, idValido, MAX_SKUS } = require('./ventas.cjs');

async function revertir(db, tx, { que, d, uid, usuario, anotar }) {
  const esVenta = que === 'anular';
  const col = esVenta ? 'ventas' : 'apartados';
  const id = d.objetivoId;
  const objetivo = await tx.get(db.collection(col).doc(id));
  const original = objetivo.data();
  if (original?.estado !== (esVenta ? 'ok' : 'pendiente')) return 'estado';
  const cantidades = cantidadesLineas(original.lineas);
  if (!cantidades || cantidades.size > MAX_SKUS) return 'lineas';

  let caja, movimientosCaja;
  if (esVenta) {
    let apartado;
    if (original.desdeApartado) {
      if (!idValido(original.desdeApartado)) return 'apartado';
      apartado = (await tx.get(db.collection('apartados').doc(original.desdeApartado))).data();
      if (apartado?.estado !== 'completado' || apartado.ventaId !== id) return 'apartado';
    }
    // Misma caja y mismo cálculo del reverso vigente.
    if (idValido(original.cajaId)) caja = await tx.get(db.collection('cajas').doc(original.cajaId));
    if (caja?.data()?.estado !== 'abierta') {
      if (!d.cajaId) return 'caja';
      caja = await tx.get(db.collection('cajas').doc(d.cajaId));
      const datos = caja.data();
      if (datos?.estado !== 'abierta' || datos.usuario !== usuario || (datos.uid != null && datos.uid !== uid)) return 'caja';
    }
    const { devolucionNeta } = await import('./nucleo/caja.mjs');
    movimientosCaja = devolucionNeta(original, apartado).map(([forma, monto]) => ({
      tipo: monto > 0 ? 'salida' : 'entrada', forma, monto: Math.abs(monto),
      motivo: `anulación ${original.numero || ''}`.trim(), usuario, fecha: d.fecha, ventaId: id,
    }));
  }

  const productos = await tx.getAll(...[...cantidades.keys()].map(sku => db.collection('productos').doc(sku)));
  if (productos.some(p => !Number.isSafeInteger(p.data()?.existencia)
    || !Number.isSafeInteger(p.data().existencia + cantidades.get(p.id)))) return 'existencia';

  for (const p of productos) {
    const cantidad = cantidades.get(p.id);
    const mov = createHash('sha256').update(JSON.stringify([que, id, p.id])).digest('hex');
    tx.update(p.ref, { existencia: p.data().existencia + cantidad, ultimoMov: mov });
    tx.create(db.collection('movimientos').doc(mov), { id: mov, sku: p.id, cantidad,
      motivo: esVenta ? 'anulación' : 'cancelación', ref: id, nota: d.motivo, usuario, fecha: d.fecha });
  }

  if (movimientosCaja?.length) tx.update(caja.ref, { movimientos: FieldValue.arrayUnion(...movimientosCaja) });
  const campo = esVenta ? 'anulacion' : 'cancelacion';
  tx.update(objetivo.ref, { estado: esVenta ? 'anulada' : 'cancelado',
    [campo]: { por: usuario, motivo: d.motivo, fecha: d.fecha } });
  const ref = esVenta ? { col, id, numero: original.numero ?? null } : { col, id };
  const total = `${(original.total || 0).toLocaleString('es-CO')} COP`;
  anotar(esVenta ? 'venta.anulada' : 'apartado.cancelado', ref,
    esVenta ? `${original.numero || 'Venta'} · ${total}` : total, { motivo: d.motivo });
  return null;
}

module.exports = { revertir };
