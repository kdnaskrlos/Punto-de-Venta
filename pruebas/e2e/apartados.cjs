// Tarea 13: apartar con abono, abonar, completar (sin volver a descontar) y cancelar (solo gestión).
const { casos, entrarComo } = require('./_servidor.cjs');
const { cambiarA } = require('./_servidor.cjs');
const texto = (p, s) => p.$eval(s, e => e.textContent.replace(/\s+/g, ' ').trim());
const existencia = (p, sku) => p.evaluate(s => window.__pos.ctx.productos[s].existencia, sku);

async function apartar(p, abono) {
  await p.evaluate(() => { const c = window.__pos.ctx; c.carrito = { lineas: [{ sku: 'J-L', cantidad: 2 }], descuento: null }; window.dispatchEvent(new CustomEvent('pos:carrito')); });
  await p.click('[data-cobro] .cobrar'); // v2.06: Apartar está en la pantalla de cobro
  await p.fill('#cli-tel', '0412-123.45.67');
  await p.click('#cli-guardar');
  if (abono != null) {
    await p.click('.forma[data-forma="efectivo-cop"]');
    await p.fill('.pago[data-forma="efectivo-cop"] input', abono);
  }
  await p.click('#cobro-apartar');
  await p.waitForSelector('text=Apartado creado');
}

casos('apartados', [
  ['Apartar con abono 0 reserva las unidades y queda pendiente', async (env, a) => {
    const p = await env.pagina({ usuario: 'vendedora', caja: true, ruta: '/vender' });
    await apartar(p, null);
    a.strictEqual(await existencia(p, 'J-L'), 3);
    a.strictEqual(await p.$('.lado-carrito .linea'), null);
    await p.click('.side .nav[aria-label="Apartados"]'); await p.waitForSelector('.apartado');
    const t = await texto(p, '.apartado');
    for (const x of ['Ana Pérez', '84.000', 'Abono', 'Saldo', 'Hoy']) a.ok(t.includes(x), `falta ${x} en ${t}`);
    a.ok(!t.includes('Abonado'), 'dice «Abono»');
    a.match(await texto(p, '.apartado .ap-fecha'), /\/\s*Hoy$/, 'los días van junto a la fecha');
    const filas = await p.$eval('.apartado', e => { const tops = [...e.children].filter(c => c.getBoundingClientRect().height > 0 && !c.classList.contains('ap-linea')).map(c => c.getBoundingClientRect().top).sort((x, y) => x - y); return tops.reduce((n, t, i) => n + (i && t - tops[i - 1] > 10 ? 1 : 0), 1); });
    a.ok(filas <= 2, `la tarjeta ocupa ${filas} líneas`);
    await p.click('.apartado');
    const d = await texto(p, '.ap-det');
    for (const x of ['Pendiente', 'Saldo pendiente', '84.000', 'Prendas']) a.ok(d.includes(x), `falta ${x} en el detalle: ${d}`);
  }],
  ['Abonar por dos medios y Completar crea la venta sin volver a descontar', async (env, a) => {
    const p = await env.pagina({ usuario: 'vendedora', caja: true, ruta: '/vender' });
    await apartar(p, '20.000');
    await p.click('.side .nav[aria-label="Apartados"]'); await p.waitForSelector('.apartado');
    a.ok((await texto(p, '.apartado')).includes('64.000'));
    await p.click('.apartado'); await p.click('#ap-abonar');
    await p.click('.forma[data-forma="efectivo-cop"]');
    await p.fill('.pago[data-forma="efectivo-cop"] input', '1.000');
    await p.click('.forma[data-forma="transferencia-cop"]');
    await p.fill('.pago[data-forma="transferencia-cop"] input', '3.000');
    await p.click('#abono-final');
    await p.waitForFunction(() => document.querySelector('.apartado')?.textContent.includes('60.000'));
    await p.click('.apartado'); a.ok((await texto(p, '.ap-det')).includes('Último abono'), 'último abono');
    await p.click('#ap-completar');
    await p.click('.forma[data-forma="efectivo-cop"]');
    await p.click('#completar-final');
    await p.waitForFunction(() => !document.querySelector('.apartado')); // sale de Pendientes
    await p.click('.filtro-ap button:has-text("Todos")');
    await p.waitForFunction(() => document.querySelector('.apartado .ap-et-saldo')?.textContent === 'Completado');
    a.strictEqual(await existencia(p, 'J-L'), 3);
    const vs = await p.evaluate(() => [...window.__pos.ctx.almacen._estado('ventas').values()]);
    a.strictEqual(vs.length, 1);
    a.strictEqual(vs[0].total, 84000);
    a.deepStrictEqual(vs[0].pagos.map(x => x.monto), [60000]);
    const abonos = await p.evaluate(() => [...window.__pos.ctx.almacen._estado('apartados').values()][0].abonos.slice(1));
    a.deepStrictEqual(abonos.map(x => [x.forma, x.monto]), [['efectivo-cop', 1000], ['transferencia-cop', 3000]]);
    a.ok(abonos[0].operacionId && abonos[0].operacionId === abonos[1].operacionId);
  }],
  ['La vendedora no cancela; la encargada sí y devuelve existencias', async (env, a) => {
    const p = await env.pagina({ usuario: 'vendedora', caja: true, ruta: '/vender' });
    await apartar(p, null);
    await p.click('.side .nav[aria-label="Apartados"]'); await p.waitForSelector('.apartado');
    await p.click('.apartado'); await p.waitForSelector('#ap-abonar');
    a.strictEqual(await p.$('#ap-cancelar'), null);
    await p.keyboard.press('Escape');
    await cambiarA(p, 'encargada');
    await p.click('.side .nav[aria-label="Apartados"]'); await p.waitForSelector('.apartado');
    await p.click('.apartado'); await p.click('#ap-cancelar');
    await p.fill('#motivo', 'El cliente no volvió');
    await p.click('#motivo-final');
    await p.getByRole('status').filter({ hasText: 'Apartado cancelado' }).waitFor();
    await p.waitForFunction(() => !document.querySelector('.apartado')); // sale de Pendientes
    await p.click('.filtro-ap button:has-text("Todos")');
    await p.waitForFunction(() => document.querySelector('.apartado .ap-et-saldo')?.textContent === 'Cancelado');
    a.strictEqual(await existencia(p, 'J-L'), 5);
    a.deepStrictEqual(p.errores, []);
  }],
  ...[
    ['encolada', { ok: true, offline: true, estadoSync: 'local_pendiente' }, 'Cancelación pendiente de sincronización'],
    ['histórica sin respuesta', { ok: true, offline: true }, 'Cancelación pendiente de sincronización'],
    ['rechazada', { ok: false, error: 'conflicto', estadoSync: 'rechazada_conflicto' }, 'Cancelación en conflicto. Avisa a gestión.'],
  ].map(([estado, resultado, mensaje]) => ['ESC-103: cancelación ' + estado, async (env, a) => {
    const p = await env.pagina({ usuario: 'admin', caja: true, ruta: '/vender' });
    await apartar(p, null);
    await p.evaluate(r => { window.__pos.ctx.almacen.cancelarApartado = async () => r; }, resultado);
    await p.click('.side .nav[aria-label="Apartados"]');
    await p.click('.apartado');
    await p.click('#ap-cancelar');
    await p.fill('#motivo', 'Control');
    await p.click('#motivo-final');
    const aviso = p.locator('.toast').last();
    await aviso.waitFor();
    a.strictEqual(await aviso.innerText(), mensaje);
    a.strictEqual(await aviso.evaluate(el => el.classList.contains('malo')), !resultado.ok);
  }]),
  ['Sin apartados explica cómo se crean', async (env, a) => {
    const p = await env.pagina({ ruta: '/apartados' });
    a.match(await p.innerText('.vista'), /en la pantalla de cobro con «Apartar»/);
  }],
  ['v1.91 · Teléfono: los chips de filtro tienen el contorno completo', async (env, a) => {
    const p = await env.pagina({ ancho: 390, alto: 844, ruta: '/apartados' });
    const b = await p.$$eval('.filtro-ap .chip', e => e.map(x => { const s = getComputedStyle(x); return [s.borderTopWidth, s.borderRightWidth, s.borderBottomWidth, s.borderLeftWidth].join(' '); }));
    a.ok(b.length >= 4 && b.every(x => x === '1px 1px 1px 1px'), b.join(' | '));
  }],
  ['v2.06 · Al tocar el monto de una forma de pago (abonar, completar y apartar; teléfono y computadora) el pago no se quita', async (env, a) => {
    // Revisa toda la caja del monto: ningún otro control (p. ej. la zona de la papelera) puede taparla.
    const tocar = async (p, donde) => {
      const sel = '.pago[data-forma="efectivo-cop"] input';
      await p.waitForTimeout(400); // termina de abrirse la tarjeta del pago
      await p.$eval(sel, i => i.scrollIntoView({ block: 'center' }));
      const tapado = await p.$eval(sel, i => { const r = i.getBoundingClientRect(); const fuera = [];
        for (const fx of [.03, .25, .5, .75, .97]) for (const fy of [.1, .5, .9]) { const e = document.elementFromPoint(r.left + r.width * fx, r.top + r.height * fy); if (e !== i) fuera.push(e?.className || e?.tagName); }
        return fuera; });
      a.deepStrictEqual(tapado, [], `${donde}: algo tapa el campo del monto`);
      const b = await (await p.$(sel)).boundingBox();
      for (const fx of [.05, .5, .95]) { await p.mouse.click(b.x + b.width * fx, b.y + b.height / 2); await p.waitForTimeout(80); }
      await p.waitForTimeout(300);
      a.strictEqual(await p.$$eval('.pagos .pago', e => e.length), 1, `${donde}: el pago sigue ahí`);
    };
    for (const opc of [{ ancho: 390, alto: 844 }, { ancho: 1440, alto: 900 }]) {
      const p = await env.pagina({ ...opc, usuario: 'vendedora', caja: true, ruta: '/vender' });
      await p.evaluate(() => { const c = window.__pos.ctx; c.carrito = { lineas: [{ sku: 'J-L', cantidad: 2 }], descuento: null }; window.dispatchEvent(new CustomEvent('pos:carrito')); });
      await p.click('[data-cobro] .cobrar');
      await p.fill('#cli-tel', '0412-123.45.67'); await p.click('#cli-guardar');
      await p.click('.forma[data-forma="efectivo-cop"]'); await tocar(p, `apartar ${opc.ancho}`);
      await p.fill('.pago[data-forma="efectivo-cop"] input', '20.000');
      await p.click('#cobro-apartar'); await p.waitForSelector('text=Apartado creado');
      await p.click('.side .nav[aria-label="Apartados"]'); await p.waitForSelector('.apartado');
      await p.click('.apartado'); await p.click('#ap-abonar');
      await p.click('.forma[data-forma="efectivo-cop"]'); await tocar(p, `abonar ${opc.ancho}`);
      await p.keyboard.press('Escape'); await p.waitForTimeout(300);
      if (!(await p.isVisible('#ap-completar'))) await p.click('.apartado');
      await p.click('#ap-completar');
      await p.click('.forma[data-forma="efectivo-cop"]'); await tocar(p, `completar ${opc.ancho}`);
    }
  }],
]);
