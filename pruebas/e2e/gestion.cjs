// Tarea 16: Inicio por rol, autorizaciones, ganancia congelada, anular, comisiones, reportes y ajustes.
const { casos, entrarComo } = require('./_servidor.cjs');
const texto = (p, s) => p.$eval(s, e => e.textContent.replace(/\s+/g, ' ').trim());

// Venta de 1 Jogger M a 116.000 en efectivo (costo del jogger: 17.000 → ganancia 99.000; comisión 4.000).
async function vender(p) {
  return p.evaluate(async () => {
    const a = window.__pos.ctx.almacen;
    const id = a.nuevoId();
    await a.guardarVenta({ id, fecha: new Date().toISOString(), cliente: { nombre: 'Ana', telefono: '584121234567' },
      lineas: [{ sku: 'J-M', nombre: 'Jogger Texcol Caballero Negro', talla: 'M', cantidad: 1, precioUnit: 116000, subtotal: 116000, tramo: 0, comision: 4000, reducida: false }],
      subtotal: 116000, descuento: null, total: 116000,
      pagos: [{ forma: 'efectivo-cop', nombre: 'Efectivo pesos', moneda: 'COP', monto: 116000, equivalenteCop: 116000 }], vuelto: null, tasas: { copPorUsd: 3900, bsPorUsd: 1075 } });
    return id;
  });
}
async function cambiarA(p, usuario, pin) {
  await p.evaluate(() => window.__pos.ctx.almacen.salir());
  await entrarComo(p, usuario, pin);
}

casos('gestion', [
  ['v2.27 · Actividad: el ajuste de tasas y el de inventario quedan registrados con quién y desde qué aparato; la vendedora no la ve', async (env, a) => {
    const p = await env.pagina({ ruta: '/reportes' });
    await p.evaluate(async () => { const A = window.__pos.ctx.almacen; await A.guardarAjustes('tasas', { copPorUsd: 3333 }); await A.ajustarExistencia('B-S', -1, 'Dañada', 'mancha'); });
    await p.click('.rep-fila.rep-act'); await p.waitForSelector('.act-fila');
    const t = await p.innerText('.act-lista');
    for (const x of ['Ajustes', 'Tasa del peso', '3.333', 'Ajuste de inventario', 'Dañada: mancha', '@admin']) a.ok(t.includes(x), `falta ${x} en ${t.slice(0, 300)}`);
    await p.click('.act-filtros .chip:has-text("Inventario")');
    a.strictEqual(await p.$$eval('.act-fila', f => f.every(x => /^(inventario|oferta|foto)\./.test(x.dataset.tipo))), true);
    const v = await env.pagina({ usuario: 'vendedora', ruta: '/reportes' });
    a.strictEqual(await v.$('.rep-fila.rep-act'), null, 'la vendedora no ve Actividad');
    a.deepStrictEqual(p.errores, []);
  }],
  ['Inicio admin: ventas de hoy y ganancia; la vendedora no ve ganancia', async (env, a) => {
    const p = await env.pagina({ usuario: 'vendedora', caja: true });
    await vender(p);
    a.strictEqual(await p.$('.tile[data-k="ganancia"]'), null);
    a.ok((await texto(p, '.tile[data-k="mis-ventas"]')).includes('116.000'));
    await cambiarA(p, 'admin');
    await p.waitForFunction(() => document.querySelector('.tile[data-k="ventas"] .val')?.textContent === '116.000');
    await p.waitForFunction(() => document.querySelector('.tile[data-k="ganancia"] .val')?.textContent === '99.000');
  }],
  ['Ganancia congelada: cambiar el costo después no la mueve', async (env, a) => {
    const p = await env.pagina({ usuario: 'admin', caja: true });
    await vender(p);
    await p.waitForFunction(() => document.querySelector('.tile[data-k="ganancia"] .val')?.textContent === '99.000');
    await p.evaluate(() => window.__pos.ctx.almacen.aplicarImportacion({ nuevos: [], cambios: [{ sku: 'J-M', campos: { costo: 30000 } }], iguales: [], faltantes: [] }));
    await p.evaluate(() => { location.hash = '/reportes'; });
    await p.waitForSelector('.rep-kpi[data-k="ganancia"]');
    a.strictEqual(await texto(p, '.rep-kpi[data-k="ganancia"] .val'), '99.000');
  }],
  ['Autorización: la pide la vendedora, la aprueba el admin; la encargada no la ve', async (env, a) => {
    const p = await env.pagina({ usuario: 'vendedora' });
    await p.evaluate(() => window.__pos.ctx.almacen.solicitarAutorizacion({ pct: 10, tipo: 'pct', valor: 10, subtotal: 100000 }));
    await cambiarA(p, 'encargada');
    a.strictEqual(await p.$('.autorizacion'), null);
    await cambiarA(p, 'admin');
    await p.click('.autorizacion button:has-text("Aprobar")');
    await p.waitForFunction(() => [...window.__pos.ctx.almacen._estado('autorizaciones').values()][0].estado === 'aprobada');
  }],
  ['Alerta de existencia negativa', async (env, a) => {
    const p = await env.pagina({ usuario: 'admin' });
    await p.evaluate(() => { const al = window.__pos.ctx.almacen; al._estado('productos').get('B-L').existencia = -1; al.ajustarExistencia('B-S', 1, 'Conteo'); });
    await p.waitForSelector('text=Existencia negativa');
    a.ok((await texto(p, '.alertas')).includes('Buzo Etanol Caballero Gris · Talla L'));
  }],
  ['Anular desde Inicio (encargada): existencia vuelve y la comisión no cuenta', async (env, a) => {
    const p = await env.pagina({ usuario: 'vendedora', caja: true });
    await vender(p);
    await cambiarA(p, 'encargada');
    a.strictEqual(await p.$('.venta-hoy button:has-text("Anular")'), null, 'la lista no tiene botón Anular');
    await p.click('.venta-hoy');
    await p.click('#det-anular');
    await p.fill('#motivo', 'Cliente devolvió');
    await p.click('#motivo-final');
    await p.getByRole('status').filter({ hasText: 'Venta anulada' }).waitFor();
    await p.waitForFunction(() => window.__pos.ctx.productos['J-M'].existencia === 5);
    await p.evaluate(() => { location.hash = '/comisiones'; });
    await p.waitForSelector('#com-pendiente');
    a.ok((await texto(p, '.resumen-com')).includes('Sin comisiones en el período'));
  }],
  ...[
    ['encolada', { ok: true, offline: true, estadoSync: 'local_pendiente' }, 'Anulación pendiente de sincronización'],
    ['histórica sin respuesta', { ok: true, offline: true }, 'Anulación pendiente de sincronización'],
    ['rechazada', { ok: false, error: 'conflicto', estadoSync: 'rechazada_conflicto' }, 'Anulación en conflicto. Avisa a gestión.'],
  ].map(([estado, resultado, mensaje]) => ['ESC-103: anulación ' + estado, async (env, a) => {
    const p = await env.pagina({ usuario: 'admin', caja: true });
    await vender(p);
    await p.evaluate(r => { window.__pos.ctx.almacen.anularVenta = async () => r; }, resultado);
    await p.click('.venta-hoy');
    await p.click('#det-anular');
    await p.fill('#motivo', 'Control');
    await p.click('#motivo-final');
    const aviso = p.locator('.toast').last();
    await aviso.waitFor();
    a.strictEqual(await aviso.innerText(), mensaje);
    a.strictEqual(await aviso.evaluate(el => el.classList.contains('malo')), !resultado.ok);
  }]),
  ...[
    ['Aprobar', { ok: true, offline: true }, 'Respuesta pendiente de sincronización'],
    ['Rechazar', { ok: false, error: 'permiso' }, 'No se pudo responder la autorización'],
  ].map(([accion, resultado, mensaje]) => ['ESC-013/103: autorización ' + accion, async (env, a) => {
    const p = await env.pagina({ usuario: 'admin' });
    await p.evaluate(async r => {
      const al = window.__pos.ctx.almacen;
      await al.solicitarAutorizacion({ pct: 10, tipo: 'pct', valor: 10, subtotal: 100000 });
      al.responderAutorizacion = async () => r;
    }, resultado);
    await p.locator('.autorizacion').getByRole('button', { name: accion }).click();
    const aviso = p.locator('.toast').last();
    await aviso.waitFor();
    a.strictEqual(await aviso.innerText(), mensaje);
    a.strictEqual(await aviso.evaluate(el => el.classList.contains('malo')), !resultado.ok);
  }]),
  ['Comisiones: total y marcar como pagadas', async (env, a) => {
    const p = await env.pagina({ usuario: 'vendedora', caja: true });
    await vender(p);
    await cambiarA(p, 'encargada');
    await p.evaluate(() => { location.hash = '/comisiones'; });
    await p.waitForSelector('#com-pendiente');
    a.strictEqual(await texto(p, '#com-pendiente'), '4.000');
    await p.click('#com-pagar');
    await p.waitForFunction(() => document.querySelector('.resumen-com')?.textContent.includes('Todo pagado'));
  }],
  ['Reportes: más vendidos y existencias bajas', async (env, a) => {
    const p = await env.pagina({ usuario: 'admin', caja: true });
    await vender(p);
    await p.evaluate(() => { location.hash = '/reportes'; });
    await p.waitForSelector('.mas-vendidos');
    a.ok((await texto(p, '.mas-vendidos')).includes('Jogger Texcol Caballero Negro'));
    await p.click('.rep-fila.bajas');
    a.ok((await texto(p, '.bajas-det')).includes('Buzo Etanol Caballero'));
    a.match(await texto(p, '.bajas-det .rd-fila .rd-n small'), /^Talla \S+ · Gris/, 'talla, color y tela debajo del nombre');
  }],
  ['v2.01 · Reportes: Hoy / Semana / Mes / Año; Año va por meses; ventanas con total arriba', async (env, a) => {
    const p = await env.pagina({ usuario: 'admin', caja: true });
    await vender(p);
    await p.evaluate(() => { location.hash = '/reportes'; });
    await p.waitForSelector('.rep-resumen');
    a.deepStrictEqual(await p.$$eval('.cab-vista .segmentado button', b => b.map(x => x.textContent)), ['Hoy', 'Semana', 'Mes', 'Año']);
    await p.click('.cab-vista .segmentado button:text("Año")');
    await p.waitForSelector('.graf[aria-label="Ventas por mes"]');
    a.ok(await p.$('.rep.rep-anim'), 'anima al cambiar de período');
    a.strictEqual(await p.$eval('.rep-pagos .rep-ver', e => getComputedStyle(e).color), 'rgb(21, 128, 61)');
    await p.click('.rep-pagos .rep-ver');
    await p.waitForSelector('.capa .rd .rd-hero');
    a.match(await texto(p, '.capa .rd-hero .rh-lado'), /^Efectivo \d+ % ?Digital \d+ %$/);
    a.ok(await p.$$eval('.capa .rd-fila', f => f.length >= 1));
  }],
  ['v2.01 · Inventario: Género en orden Todos / Unisex / Dama / Niño / Niña', async (env, a) => {
    const p = await env.pagina({ ruta: '/inventario' });
    await p.click('#fCat'); await p.waitForTimeout(250);
    const ops = await p.$$eval('[role="menu"] [role="menuitem"], .menu-op, .capa button', b => b.map(x => x.textContent.trim()).filter(Boolean));
    const g = ['Todos', 'Unisex', 'Dama', 'Niño', 'Niña'].filter(x => ops.includes(x));
    a.deepStrictEqual(ops.filter(x => g.includes(x)), g, ops.join(' / '));
  }],
  ['Ninguna pantalla muestra "null" ni "undefined"', async (env, a) => {
    for (const usuario of ['vendedora', 'encargada', 'admin']) {
      const p = await env.pagina({ usuario, caja: true });
      for (const ruta of ['/inicio', '/vender', '/apartados', '/inventario', '/caja', '/reportes', '/comisiones', '/ajustes']) {
        await p.evaluate(r => { location.hash = r; }, ruta); await p.waitForTimeout(150);
        const t = await p.innerText('.vista');
        a.ok(!/\bnull\b|\bundefined\b/.test(t), `${usuario} ${ruta}: ${t.slice(0, 120)}`);
      }
      await p.context().close();
    }
  }],
  ['Ajustes: tasa COP, usuario nuevo con PIN y desactivarlo', async (env, a) => {
    const p = await env.pagina({ usuario: 'admin', ruta: '/ajustes' });
    await p.fill('#aj-cop', '4.000');
    await p.click('#aj-guardar');
    await p.waitForFunction(() => document.querySelector('.topbar .tasas').textContent.includes('4.000'));
    await p.evaluate(() => { location.hash = '/usuarios'; });
    await p.click('#nu-abrir');
    await p.fill('#nu-nombre', 'María Gómez');
    a.strictEqual(await p.inputValue('#nu-usuario'), 'maria', 'el usuario se llena solo');
    a.match(await p.inputValue('#nu-pin'), /^\d{4}$/, 'PIN sugerido');
    await p.click('#nu-rol [data-rol="vendedora"]'); await p.fill('#nu-pin', '5555');
    await p.click('#nu-crear');
    await p.waitForSelector('pre.cred:has-text("PIN: 5555")');
    await p.click('.capa button:has-text("Listo")');
    await p.waitForSelector('.usuario[data-usuario="maria"]');
    await cambiarA(p, 'maria', '5555');
    a.ok(await p.$('.side .nav[aria-label="Vender"]'));
    await cambiarA(p, 'admin');
    await p.evaluate(() => { location.hash = '/usuarios'; });
    await p.click('.usuario[data-usuario="maria"] .u-cab');
    await p.click('.usuario[data-usuario="maria"] button:has-text("Desactivar")');
    await p.waitForSelector('.usuario[data-usuario="maria"] .est.n');
    await p.evaluate(() => window.__pos.ctx.almacen.salir());
    await p.fill('#entrar-usuario', 'maria'); await p.fill('#entrar-pin', '5555'); await p.click('#entrar-btn');
    await p.waitForSelector('text=Usuario desactivado');
    a.deepStrictEqual(p.errores, []);
  }],
  ['Usuarios: eliminar pide confirmación, quita la tarjeta y ya no deja entrar', async (env, a) => {
    const p = await env.pagina({ ancho: 360, alto: 780, ruta: '/usuarios' });
    await p.click('#nu-abrir'); await p.fill('#nu-nombre', 'Rosa Pérez');
    await p.click('#nu-rol [data-rol="vendedora"]'); await p.fill('#nu-pin', '4321');
    await p.click('#nu-crear'); await p.click('.capa button:has-text("Listo")');
    await p.waitForSelector('.usuario[data-usuario="rosa"]');
    await p.click('.usuario[data-usuario="rosa"] .u-cab');
    await p.click('.usuario[data-usuario="rosa"] [data-eliminar]');
    await p.click('#eliminar-si');
    await p.waitForSelector('.usuario[data-usuario="rosa"]', { state: 'detached' });
    a.strictEqual((await p.evaluate(() => window.__pos.ctx.almacen.entrar('rosa', '4321'))).ok, false);
    a.strictEqual(await p.$('.usuario[data-usuario="admin"] [data-eliminar]'), null, 'no se puede eliminar a uno mismo');
    a.deepStrictEqual(p.errores, []);
  }],
  ['Fechas con calendario propio: un solo calendario para el rango, sin el selector del teléfono', async (env, a) => {
    const p = await env.pagina({ ancho: 360, alto: 780, ruta: '/reportes' });
    a.strictEqual(!!(await p.$('input[type=date]')), false, 'no debe haber selector de fecha del teléfono');
    a.ok(await p.$('.segmentado button:text-is("Semana")'));
    await p.click('#rango-btn');
    await p.waitForSelector('.calendario');
    a.strictEqual(await p.$$eval('.calendario .cal-actual .dia', d => d.length), 42);
    const mes = await p.evaluate(() => { const d = new Date(); return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0')]; });
    await p.click(`.calendario .cal-actual .dia[data-fecha="${mes[0]}-${mes[1]}-03"]`);
    await p.click(`.calendario .cal-actual .dia[data-fecha="${mes[0]}-${mes[1]}-05"]`);
    a.strictEqual(await p.$$eval('.calendario .cal-actual .dia.en-rango', d => d.length), 3);
    await p.click('.calendario-aplicar');
    await p.waitForSelector('.calendario', { state: 'detached' });
    a.match(await texto(p, '#rango-btn'), /^3 – 5 \w{3}$/);
  }],
  ['Comisiones: solo gana la vendedora salvo que el administrador marque a otro en Usuarios', async (env, a) => {
    const p = await env.pagina({ ancho: 360, alto: 780, ruta: '/comisiones' });
    await p.waitForSelector('.com-hero');
    a.ok((await texto(p, '.com-hero')).includes('Vendedora'));
    a.ok(await p.$eval('#com-vendedor', e => e.hidden), 'con una sola persona no hay selector');
    await p.evaluate(() => { location.hash = '/usuarios'; });
    a.strictEqual(await p.$eval('[data-comision="encargada"]', e => e.checked), false);
    a.strictEqual(await p.$eval('[data-comision="vendedora"]', e => e.checked), true);
    await p.click('.usuario[data-usuario="encargada"] .u-cab');
    await p.click('[data-comision="encargada"]');
    await p.evaluate(() => { location.hash = '/comisiones'; });
    await p.waitForSelector('#com-vendedor:not([hidden]) [data-usuario="encargada"]');
    a.strictEqual(!!(await p.$('select')), false, 'no debe haber lista del teléfono');
  }],
  ['Reportes: "Más vendidos" vacío lo dice', async (env, a) => {
    const p = await env.pagina({ ruta: '/reportes' });
    a.match(await texto(p, '.mas-vendidos'), /Sin ventas en este período/);
  }],
  ['Teléfono: los textos de los recuadros de Inicio caben en una línea', async (env, a) => {
    const p = await env.pagina({ ancho: 360, alto: 780 });
    const altos = await p.$$eval('.tile .sub', els => els.map(e => [e.textContent, Math.round(e.getBoundingClientRect().height)]));
    for (const [t, alto] of altos) a.ok(alto <= 20, `«${t}» ocupa ${alto} px`);
  }],
  ['Ajustes de tasas como la Calculadora: tarjetas Binance/BCV/Manual con su tasa; recargo solo en Binance', async (env, a) => {
    const p = await env.pagina({ ancho: 360, alto: 780, ruta: '/ajustes' });
    await p.evaluate(() => { const c = window.__pos.ctx; c.tasaRemota = { rate: 1074.57, updated_at: new Date(Date.now() - 15 * 60000).toISOString(), bcv: { rate: 904.45, updated_at: new Date(Date.now() - 15 * 60000).toISOString() } }; location.hash = '/mas'; });
    await p.evaluate(() => { location.hash = '/ajustes'; });
    await p.waitForSelector('#aj-bs-modo .modo-bs');
    a.match(await p.innerText('.fila-usd:has(#aj-cop)'), /1 USD =/);
    await p.click('#aj-bs-modo [data-modo="binance"]');
    await p.fill('#aj-recargo', '15');
    // v2.03: la fuente y hace cuánto bajo el nombre; la tasa a la derecha con «Bs por USD»; el recargo dice sobre qué se suma.
    a.match(await p.innerText('[data-modo="binance"] .mb-t'), /hace 15 min/);
    a.match(await p.innerText('[data-modo="binance"] .mb-extra'), /sobre 1\.074,57/);
    a.strictEqual(await p.innerText('[data-modo="binance"] .modo-val'), '1.089,57');
    a.strictEqual(await p.innerText('[data-modo="bcv"] .modo-val'), '904,45');
    a.match(await p.innerText('[data-modo="bcv"] .mb-val'), /Bs por USD/);
    a.strictEqual(await p.isVisible('#aj-recargo'), true);
    await p.click('#aj-bs-modo [data-modo="bcv"]');
    a.strictEqual(await p.isVisible('#aj-recargo'), false);
    a.strictEqual(await p.getAttribute('[data-modo="bcv"]', 'aria-checked'), 'true');
    // v2.06: Manual es una sola fila con el campo donde va la tasa (siempre a la vista).
    a.strictEqual(await p.isVisible('#aj-bs-manual'), true);
    await p.click('#aj-bs-modo [data-modo="manual"]');
    await p.fill('#aj-bs-manual', '1.100');
    a.strictEqual(await p.getAttribute('[data-modo="manual"]', 'aria-checked'), 'true');
    await p.click('#aj-guardar');
    await p.waitForFunction(() => window.__pos.ctx.ajustesTasas?.bsModo === 'manual');
    a.strictEqual(await p.evaluate(() => window.__pos.ctx.tasas.bsPorUsd), 1100);
  }],
  ['Ajustes: comisiones con punto de miles y nombres de formas de pago completos', async (env, a) => {
    const p = await env.pagina({ ancho: 360, alto: 780, ruta: '/ajustes' });
    await p.click('#aj-tab-venta');
    a.strictEqual(await p.$('#aj-tienda'), null, 'sin nombre de la tienda');
    a.strictEqual(await p.$('#aj-desc-max'), null, 'sin descuento máximo de la vendedora');
    a.strictEqual(await p.isVisible('#aj-com-0-normal'), false, 'la comisión va plegada');
    await p.click('#aj-comision summary');
    a.strictEqual(await p.inputValue('#aj-com-0-normal'), '4.000');
    a.strictEqual(await p.getAttribute('#aj-com-4-normal', 'placeholder'), null, 'v1.99: sin texto de ejemplo dentro de los campos');
    const cortados = await p.$$eval('.forma-aj input.inp', els => els.filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.value));
    a.deepStrictEqual(cortados, []);
  }],
  ['Los recuadros usan los colores de moneda solo para monedas', async (env, a) => {
    for (const ruta of ['/inicio', '/reportes', '/inventario']) {
      const p = await env.pagina({ ruta });
      const malos = await p.$$eval('.tile', e => e.filter(x => /--(cop|usd|bs)\)/.test(x.getAttribute('style') || '')).map(x => x.textContent.slice(0, 30)));
      a.deepStrictEqual(malos, [], ruta);
      await p.context().close();
    }
  }],
  ['Ajustes: un solo "Guardar cambios" fijo al final que se activa al cambiar algo', async (env, a) => {
    const p = await env.pagina({ ancho: 360, alto: 780, ruta: '/ajustes' });
    a.strictEqual(await p.$$eval('button', b => b.filter(x => !x.closest('.aviso-guardar') && /^Guardar( tasas)?$/.test(x.textContent.trim())).length), 0);
    a.strictEqual(await p.isDisabled('#aj-guardar'), true);
    await p.click('#aj-tab-venta');
    await p.fill('#aj-redondeo', '50');
    a.strictEqual(await p.isDisabled('#aj-guardar'), false);
    await p.click('#aj-guardar');
    await p.waitForFunction(() => window.__pos.ctx.ajustes.redondeo === 50);
    await p.waitForFunction(() => document.querySelector('#aj-guardar').disabled);
  }],
  ['Calendario: "hoy" se distingue aunque esté elegido', async (env, a) => {
    const p = await env.pagina({ ruta: '/reportes' });
    await p.click('#rango-btn');
    const c = await p.$eval('.calendario .cal-actual .dia.hoy', e => getComputedStyle(e, '::after').content);
    a.notStrictEqual(c, 'none');
  }],
  ['Ajustes: 4 apartados, sin modo oscuro; formas de pago en tarjetas que se activan, agregan y eliminan', async (env, a) => {
    const p = await env.pagina({ ancho: 360, alto: 780, ruta: '/ajustes' });
    a.deepStrictEqual(await p.$$eval('.pestanas-aj button', b => b.map(x => x.textContent)), ['Tasas', 'Venta', 'Pagos', 'Recibo']);
    a.strictEqual(await p.$('text=Apariencia'), null);
    a.strictEqual(await p.$('#aj-tema'), null);
    a.strictEqual(await p.$('text=/oscuro/i'), null);
    await p.click('#aj-tab-pagos');
    const zelle = '.forma-tarjeta[data-forma="zelle"]';
    a.ok(await p.$(zelle + '.activa'));
    await p.click(zelle + ' .forma-toque');
    a.strictEqual(await p.$(zelle + '.activa'), null);
    a.strictEqual(await p.$eval(zelle, e => getComputedStyle(e).opacity), '0.5');
    const cols = await p.$$eval('.formas-aj .forma-tarjeta', e => new Set(e.map(x => Math.round(x.getBoundingClientRect().left))).size);
    a.strictEqual(cols, 2, 'formas de pago en dos columnas');
    a.ok(!(await texto(p, '.formas-aj')).match(/Activa|Apagada/), 'sin texto de activa/apagada');
    await p.click('.forma-tarjeta[data-forma="usdt"] [aria-label^="Opciones"]');
    await p.click('.forma-tarjeta[data-forma="usdt"] [aria-label^="Eliminar"]');
    a.strictEqual(await p.$('.forma-tarjeta[data-forma="usdt"]'), null);
    await p.click('#aj-forma-nueva');
    await p.fill('#fp-nombre', 'Bancolombia'); await p.click('#fp-moneda [data-moneda="COP"]'); await p.click('.iconos-forma [data-icono="movil"]');
    await p.click('#fp-guardar');
    a.ok(await p.$('.forma-tarjeta[data-forma="bancolombia"].activa'));
    await p.click('#aj-guardar');
    await p.waitForFunction(() => window.__pos.ctx.ajustes.formasPago.some(f => f.id === 'bancolombia'));
    const f = await p.evaluate(() => window.__pos.ctx.ajustes.formasPago.map(x => [x.id, x.activa !== false]));
    a.ok(!f.some(x => x[0] === 'usdt'));
    a.deepStrictEqual(f.find(x => x[0] === 'zelle'), ['zelle', false]);
    a.deepStrictEqual(f.find(x => x[0] === 'bancolombia'), ['bancolombia', true]);
  }],
  ['Ajustes: el recibo se edita con vista previa arriba y variables, y se usa al vender', async (env, a) => {
    const p = await env.pagina({ ancho: 360, alto: 780, ruta: '/ajustes' });
    await p.click('#aj-tab-recibo');
    const orden = await p.$eval('#aj-recibo-vista', v => v.getBoundingClientRect().top < document.querySelector('#aj-plantilla').getBoundingClientRect().top);
    a.ok(orden, 'la vista previa va primero');
    a.match(await p.innerText('#aj-recibo-vista'), /Hola, Juan Pérez/);
    await p.fill('#aj-plantilla', 'Gracias ');
    await p.click('.chips-recibo [data-variable="cliente"]');
    a.strictEqual(await p.inputValue('#aj-plantilla'), 'Gracias {cliente}');
    a.strictEqual(await p.innerText('#aj-recibo-vista'), 'Gracias Juan Pérez');
    await p.click('#aj-guardar');
    await p.waitForFunction(() => window.__pos.ctx.ajustes.recibo?.plantilla === 'Gracias {cliente}');
    await p.click('#aj-recibo-original');
    a.match(await p.innerText('#aj-recibo-vista'), /Resumen de tu compra/);
  }],
  ['Más → Usuarios (debajo de Comisiones); las opciones de la cuenta van en la tarjeta propia, sin «(tú)»', async (env, a) => {
    const p = await env.pagina({ ancho: 360, alto: 780, ruta: '/mas' });
    const filas = await p.$$eval('.lista-mas .mas-t', b => b.map(x => x.textContent.trim()));
    a.ok(filas.indexOf('Usuarios') === filas.indexOf('Comisiones') + 1, filas.join(','));
    a.strictEqual(await p.$('.vista .cuenta'), null);
    await p.click('.lista-mas .fila-btn:has-text("Usuarios")');
    await p.waitForSelector('.usuario[data-usuario="admin"]');
    a.strictEqual(await p.$('#mi-cuenta'), null, 'sin sección Mi cuenta para el administrador');
    a.ok(!(await p.innerText('.usuario[data-usuario="admin"] .u-cab')).includes('(tú)'), 'sin «(tú)»');
    a.ok(await p.$('.usuario[data-usuario="admin"] .u-cuerpo .probar'), 'opciones de la cuenta en la tarjeta propia');
    a.strictEqual(await p.$('.pestanas-aj'), null);
  }],
  ['Ajustes: cambiar solo el modo de Bs muestra "Guardar" y queda guardado; sin título de pantalla', async (env, a) => {
    const p = await env.pagina({ ancho: 360, alto: 780, ruta: '/ajustes' });
    a.strictEqual(await p.$('.vista h1'), null);
    await p.click('#aj-bs-modo [data-modo="bcv"]');
    a.strictEqual(await p.isDisabled('#aj-guardar'), false);
    await p.click('#aj-guardar');
    await p.waitForFunction(() => window.__pos.ctx.ajustesTasas?.bsModo === 'bcv');
    await p.evaluate(() => { location.hash = '/mas'; }); await p.evaluate(() => { location.hash = '/ajustes'; });
    a.strictEqual(await p.getAttribute('#aj-bs-modo [data-modo="bcv"]', 'aria-pressed'), 'true');
  }],
  ['En móvil, Más conserva Modo demo sobre la versión y no ofrece controles de ejemplos', async (env, a) => {
    const p = await env.pagina({ movil: true, ruta: '/mas' });
    const orden = await p.$eval('#modo-demo', b => b.getBoundingClientRect().top < document.querySelector('.ver-pie').getBoundingClientRect().top);
    a.ok(orden, 'Modo demo arriba de la versión');
    a.strictEqual(await p.$('#modo-prueba, #quitar-ejemplos'), null);
    await p.evaluate(() => { location.hash = '/ajustes'; });
    await p.waitForSelector('#aj-guardar', { state: 'attached' });
    a.strictEqual(await p.$('#modo-prueba, #quitar-ejemplos, #modo-demo'), null);
  }],
  ['En computadora, Ajustes conserva Modo demo y las llamadas antiguas se rechazan', async (env, a) => {
    const p = await env.pagina({ ruta: '/ajustes' });
    a.ok(await p.$('#modo-demo'));
    a.strictEqual(await p.$('#modo-prueba, #quitar-ejemplos'), null);
    const retiro = await p.evaluate(async () => {
      const almacen = window.__pos.ctx.almacen;
      const antes = localStorage.getItem('pos-demo-datos');
      const resultados = [await almacen.cargarEjemplos({ productos: [{ sku: 'sintetico', demo: true }] }),
        await almacen.quitarEjemplos()];
      return { resultados, sinCambios: localStorage.getItem('pos-demo-datos') === antes };
    });
    a.deepStrictEqual(retiro, {
      resultados: [{ ok: false, error: 'retirado' }, { ok: false, error: 'retirado' }], sinCambios: true,
    });
  }],
  ['Modo demo (teléfono): ver como vendedora quita lo de gestión y «Salir» vuelve', async (env, a) => {
    const p = await env.pagina({ ancho: 360, alto: 780, query: '?demo&entrar', ruta: '/mas' });
    await p.click('#modo-demo');
    await p.click('.demo-roles [data-rol="vendedora"]');
    await p.waitForSelector('#aviso-demo:not([hidden])');
    a.match(await p.textContent('#aviso-demo'), /^Modo demo · VendedoraSalir$/, 'sin descripción');
    // Lo hecho en el modo demo es simulado: no llega al almacén real.
    const antes = await p.evaluate(() => window.__pos.ctx.almacenReal._estado('clientes').size);
    a.ok(await p.evaluate(() => window.__pos.ctx.almacen.guardarCliente({ telefono: '04140000999', nombre: 'Prueba Demo' }).then(r => r.ok)));
    a.strictEqual(await p.evaluate(() => window.__pos.ctx.almacenReal._estado('clientes').size), antes, 'no se guarda de verdad');
    a.ok(await p.evaluate(() => window.__pos.ctx.almacen._estado('productos').size > 5), 'la simulación tiene los productos');
    await p.waitForFunction(() => location.hash === '#/inicio' && document.querySelector('.vista')?.dataset.ruta === '/inicio');
    await p.evaluate(() => { location.hash = '/mas'; });
    await p.waitForSelector('.lista-mas');
    a.strictEqual(await p.$('#modo-demo'), null, 'como vendedora no ve el acceso a Modo demo');
    a.ok(!(await p.textContent('.lista-mas')).includes('Ajustes'), 'ni Ajustes');
    await p.evaluate(() => { location.hash = '/ajustes'; });
    await p.waitForFunction(() => location.hash === '#/inicio');
    await p.click('#salir-demo');
    await p.waitForSelector('#aviso-demo[hidden]', { state: 'attached' });
    a.ok(await p.evaluate(() => !window.__pos.ctx.almacenReal && !window.__pos.ctx.almacen._estado('clientes').has('04140000999')), 'al salir se descarta');
    await p.evaluate(() => { location.hash = '/mas'; });
    await p.waitForSelector('#modo-demo');
    a.deepStrictEqual(p.errores, []);
  }],
  ['Modo demo (computadora): en Ajustes; como encargada ve costos pero no Usuarios ni Ajustes', async (env, a) => {
    const p = await env.pagina({ ruta: '/ajustes' });
    await p.click('#modo-demo');
    await p.click('.demo-roles [data-rol="encargada"]');
    await p.waitForSelector('#aviso-demo:not([hidden])');
    const nav = await p.$$eval('.side .nav', ns => ns.map(n => n.getAttribute('aria-label')));
    a.ok(!nav.includes('Usuarios') && !nav.includes('Ajustes'), nav.join(','));
    await p.evaluate(() => { location.hash = '/inventario'; });
    await p.fill('#q', 'J-M'); await p.click('.stk .tarjeta-prenda[data-skus~="J-M"]');
    await p.waitForSelector('.stk-capa .sheet.in');
    a.ok((await p.textContent('.stk-capa .sheet')).includes('Costo'), 'la encargada ve costos');
    a.strictEqual(await p.$('#bSync'), null, 'sin sincronizar');
    a.deepStrictEqual(p.errores, []);
  }],
]);
