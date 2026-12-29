// Dibujos del mapa: el viaje completo (canvas, con zoom) y el croquis de la manzana (SVG).
import { E, faltan } from './datos.js?v=6';
const { Plano } = window, ML = 110574, MG = 110970, CERCA = 5; // el mayor acercamiento, en píxeles por metro: ahí se leen los números de las casas
const color = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const quieto = matchMedia('(prefers-reduced-motion: reduce)');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// alCambiar({suelto, tope}): suelto es que ya no se ve el viaje completo. alTocar(id): tocaron una parada.
export function mapaViaje(cv, { alCambiar, alTocar }) {
  const caja = cv.parentElement, cx = cv.getContext('2d'); let plano = null, lam = null, vis = null, base = null, vuelo = null, traza = null, cuadro = 0, reposo = 0, bajo = 0, suelto = false, dedos = false, W = 0, H = 0, chico = 0, dp = 1, C = {}, marcas = [], tramos = [], barrios = [], pulsada = null;
  const eje = () => [W / 2 - 23, H / 2 - 18], meta = () => vuelo ? vuelo.b : vis; // el centro útil: a la derecha van los botones y abajo la hora
  const pide = () => { if (!cuadro) cuadro = requestAnimationFrame(paso); };

  /* ---- cuánto mide y qué se ve ---- */
  function medir() { // al acercar, el mapa crece hasta el alto del canvas
    const w = cv.clientWidth, a = cv.clientHeight, n = Math.min(a, parseFloat(getComputedStyle(caja).minHeight) || a), h = suelto ? a : n, d = Math.min(3, window.devicePixelRatio || 1); if (!w || !h) return false;
    if (cv.width !== Math.round(w * d) || cv.height !== Math.round(a * d)) { cv.width = Math.round(w * d); cv.height = Math.round(a * d); }
    if (vis && H && h !== H) { const m = (h - H) / 2, baja = v => { v.y += m / v.z; }; if (vuelo) { baja(vuelo.a); baja(vuelo.b = { ...vuelo.b }); } vis = { ...vis }; baja(vis); } // lo que se ve no salta
    W = w; H = h; chico = n; dp = d; return true;
  }
  function encuadrar() {
    const xs = marcas.map(m => m.x), ys = marcas.map(m => m.y), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    base = { x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: Math.min((W - 102) / Math.max(420, x1 - x0), (chico - 104) / Math.max(260, y1 - y0)) };
  }
  const limitar = v => { const l = plano.lim; v.x = Math.max(l.x0, Math.min(l.x1, v.x)); v.y = Math.max(l.y0, Math.min(l.y1, v.y)); return v; };
  const avisa = () => alCambiar({ suelto, tope: meta().z >= CERCA * .99 });
  function soltar(si) { if (suelto === si) return; suelto = si; avisa(); medir(); } // avisa primero: la clase cambia el alto
  function volar(b) { limitar(b); if (quieto.matches) { vis = b; vuelo = null; } else vuelo = { a: { ...vis }, b, t: performance.now() }; avisa(); pide(); }

  /* ---- acercar, alejar y volver ---- */
  const completo = () => Math.abs(vis.z / base.z - 1) < .001 && Math.hypot(vis.x - base.x, vis.y - base.y) * base.z < 1;
  function todo() { soltar(false); volar({ ...base }); }
  function acercar(f, x, y) { // (x, y) se queda quieto; sin punto, el centro, o la próxima parada si se ve todo
    if (!vis) return; const z = Math.min(CERCA, meta().z * f); if (z <= base.z * 1.08) return todo(); const primera = !suelto; soltar(true); const m = meta(), [ex, ey] = eje(), s = marcas.find(q => q.sig) || marcas[0];
    volar(x === undefined && primera ? { x: s.x, y: s.y, z } : Plano.acercar(m, z, (x ?? ex) - ex, (y ?? ey) - ey));
  }
  addEventListener('scroll', () => { bajo = performance.now(); }, { passive: true });
  Plano.gestos(cv, {
    arrastra: () => suelto, empieza: () => { dedos = true; vuelo = null; }, termina: () => { dedos = false; if (vis && (suelto ? vis.z < base.z * 1.08 : !completo())) todo(); else pide(); },
    mueve: (dx, dy) => { if (!vis || !suelto) return; vis = limitar(Plano.correr(vis, dx, dy)); pide(); },
    escala: (f, x, y, dx, dy) => { if (!vis) return; dedos = true; vuelo = null; const z = Math.max(base.z * .8, Math.min(CERCA, vis.z * f)); if (z > base.z * 1.02) soltar(true); const [ex, ey] = eje(); vis = limitar(Plano.acercar(Plano.correr(vis, dx, dy), z, x - ex, y - ey)); avisa(); pide(); },
    doble: (x, y) => acercar(2.4, x, y), pulsa: (x, y) => { const id = x === undefined ? null : toque(x, y); if (id !== pulsada) { pulsada = id; pide(); } }, toca: (x, y) => { const id = toque(x, y); if (id) alTocar(id); },
    rueda: ev => ev.ctrlKey || (vis && performance.now() - bajo > 400 && (ev.deltaY < 0 ? meta().z < CERCA : suelto)), // si la página se está desplazando, la rueda sigue siendo de la página
  });
  function toque(x, y) { let m = null; if (vis) for (const k of marcas) { const d = Math.hypot(k.sx - x, k.sy - y); if (d < 28 && (!m || d < m.d)) m = { d, id: k.id }; } return m && m.id; }

  /* ---- dibujar ---- */
  function paso(t) {
    cuadro = 0; if (!vis) return; let f = 1;
    if (vuelo) { const k = Math.max(0, Math.min(1, (t - vuelo.t) / 320)); vis = k < 1 ? Plano.entre(vuelo.a, vuelo.b, 1 - Math.pow(1 - k, 3)) : vuelo.b; if (k === 1) vuelo = null; }
    if (traza !== null) { const k = Math.max(0, Math.min(1, (t - traza) / 950)); f = 1 - Math.pow(1 - k, 2.2); if (k === 1) traza = null; }
    dibujar(f, !dedos && !vuelo); if (vuelo || traza !== null) pide(); clearTimeout(reposo); if (dedos && traza === null) reposo = setTimeout(() => dibujar(1, true), 140); // con los dedos quietos también se ve nítido
  }
  function dibujar(f, firme) {
    const [ex, ey] = eje(), v = vis, T = Plano.pantalla(v, ex, ey); if (v.z >= plano.DIRECTO) plano.base(cx, v, W, H, ex, ey, dp, C); else lam.pinta(cx, v, W, H, ex, ey, dp, C, { sigue: !firme, meta: vuelo && vuelo.b });
    const largo = tramos.reduce((s, x) => s + x.L, 0) * f; cx.setTransform(v.z * dp, 0, 0, v.z * dp, ex * dp, ey * dp); cx.lineCap = cx.lineJoin = 'round';
    const linea = (q, L) => { cx.beginPath(); cx.moveTo(q[0][0] - v.x, q[0][1] - v.y); for (let i = 1, d = 0; i < q.length && d < L; i++) { const a = q[i - 1], b = q[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]), g = l ? Math.min(1, (L - d) / l) : 1; cx.lineTo(a[0] + (b[0] - a[0]) * g - v.x, a[1] + (b[1] - a[1]) * g - v.y); d += l; } cx.stroke(); };
    let va = 0; const ya = []; for (const x of tramos) { const L = Math.min(x.L, largo - va); if (L > 0) ya.push([x, L === x.L ? Infinity : L]); va += x.L; }
    const an = v.z > 1 ? 8 : 5; for (const c of [0, 1]) for (const listo of [true, false]) for (const [x, L] of ya) if (x.listo === listo) { cx.lineWidth = (c ? an : an + 3.5) / v.z; cx.strokeStyle = c ? (listo ? C.pasado : C.ruta) : C.papel; linea(x.q, L); }
    for (const m of marcas) [m.sx, m.sy] = T(m.x, m.y); const ven = marcas.filter(m => m.sx > -20 && m.sy > -20 && m.sx < W + 20 && m.sy < H + 20); const pen = ven.filter(m => !m.listo && !m.sig); Plano.numerar([...ven.filter(m => m.sig), ...pen.slice(-1), ...pen.slice(0, -1), ...ven.filter(m => m.listo)]); if (v.z < .5) ven.forEach(m => { if (m.listo) m.num = false; });
    const puestos = ven.map(m => [m.sx, m.sy, 16, 16]); puestos.push([90, H - 34, 90, 28], [W - 62, H - 34, 62, 28], [W - 34, 58, 34, 58]); if (suelto) puestos.push([68, 34, 68, 28]);
    const evita = []; if (v.z < 1.05) for (const [x] of ya) Plano.muestras(x.q, T, W, H, evita); plano.nombres(cx, v, W, H, ex, ey, dp, C, puestos, barrios, evita, v.z < .3 ? [] : ven.filter(m => m.num).map(m => ({ n: m.n, x: m.sx, y: m.sy, r: m.sig ? 16 : 14 })));
    cx.setTransform(dp, 0, 0, dp, 0, 0); cx.textAlign = 'center'; cx.textBaseline = 'middle';
    const pone = m => {
      const r = (m.num ? (m.sig ? 14.5 : 12) : m.listo ? 4.5 : 5.5) * (m.id === pulsada ? 1.3 : 1); cx.beginPath(); cx.arc(m.sx, m.sy, r, 0, 7); cx.fillStyle = m.sig ? C.amarillo : m.listo ? C.pasado : C.papel; cx.fill(); cx.lineWidth = m.num ? 3 : 2.4; cx.strokeStyle = m.sig ? C.negro : m.listo ? C.papel : C.ruta; cx.stroke();
      if (m.num) { cx.fillStyle = m.sig ? C.negro : m.listo ? C.papel : C.tinta; cx.font = `700 ${m.sig ? 17 : 15}px "Barlow Cond","Arial Narrow",Arial,sans-serif`; cx.fillText(m.o, m.sx, m.sy + .5); }
    };
    const l = ven.filter(m => m.d <= largo + 25 || f === 1); l.filter(m => !m.num).forEach(pone); l.filter(m => m.num && !m.sig).reverse().forEach(pone); l.filter(m => m.sig).forEach(pone);
  }
  function pintar(v, nuevo) { // nuevo: otro viaje; se ve completo y la ruta se traza. Si no, se queda donde lo dejaste
    if (!E.red || !v) return; const P = v.paradas.filter(p => p.lat); if (!P.length) return; if (!plano) { plano = Plano.crear(E.red, E.B); lam = plano.lamina(); } if (nuevo) { vuelo = null; soltar(false); } if (!medir()) return;
    C = { suelo: color('--m-suelo'), via: color('--m-via'), borde: color('--m-borde'), casa: color('--m-casa'), num: color('--m-num'), txt: color('--m-texto'), ruta: color('--ruta'), pasado: color('--pasado'), papel: color('--suelo'), tinta: color('--tinta'), amarillo: color('--amarillo'), negro: color('--negro') };
    const sig = P.find(p => faltan(p).length), ini = E.base || v.ini, L = ini ? [ini, ...P] : P; let d = 0;
    tramos = L.slice(1).map((p, i) => { const c = E.plan.camino(L[i], p), q = c.pts.map(z => [Plano.X(z[1]), Plano.Y(z[0])]); let l = 0; for (let j = 1; j < q.length; j++) l += Math.hypot(q[j][0] - q[j - 1][0], q[j][1] - q[j - 1][1]); return { q, L: l, listo: !faltan(p).length }; });
    marcas = P.map((p, i) => { const k = ini ? i : i - 1; if (k >= 0) d += tramos[k].L; return { id: p.id, o: p.o, n: Plano.corto(p.nom), x: Plano.X(p.lng), y: Plano.Y(p.lat), d, listo: !faltan(p).length, sig: p === sig }; });
    barrios = E.B ? E.B.barrios.map(b => { const x = Plano.X(b.p[1]), y = Plano.Y(b.p[0]); return { n: b.n, x, y, d: Math.min(...marcas.map(m => Math.hypot(m.x - x, m.y - y))) }; }).sort((a, b) => a.d - b.d) : [];
    encuadrar(); if (!suelto || !vis) { vuelo = null; vis = { ...base }; } if (nuevo && !quieto.matches) traza = performance.now(); avisa(); pide();
  }
  cv.vista = () => ({ ...vis, base, suelto, W, H, paradas: marcas.map(m => [m.id, m.sx, m.sy, m.num]) }); // para las pruebas
  return { pintar, acercar, todo };
}

let vias = null;
export function croquis(p, lejos) { // casas numeradas alrededor de la dirección, con el norte arriba
  const { B, red } = E; if (!B || !p.lat) return '';
  if (!vias) vias = red.vias.map(w => { const q = w.p.map(k => [red.LA[k], red.LO[k]]), a = q.map(z => z[0]), b = q.map(z => z[1]); return { n: w.n, t: w.t, p: q, x0: Math.min(...b), x1: Math.max(...b), y0: Math.min(...a), y1: Math.max(...a) }; });
  const W = 360, H = 216, casas = B.alrededor(p.lat, p.lng, 30).some(m => m.l.some(c => B.metros(c.lat, c.lng, p.lat, p.lng) < 12));
  const R = casas && !lejos ? 50 : casas || !lejos ? 125 : 300, k = W / (2 * R), x = g => W / 2 + (g - p.lng) * MG * k, y = l => H / 2 - (l - p.lat) * ML * k, mx = R / MG * 1.3, my = R / ML, f = v => v.toFixed(1);
  const an = [17, 14, 10, 6].map(v => v * k / 3.4 + 2), vis = vias.filter(c => c.x1 > p.lng - mx && c.x0 < p.lng + mx && c.y1 > p.lat - my && c.y0 < p.lat + my).sort((a, b) => b.t - a.t);
  let s = vis.map(c => `<polyline points="${c.p.map(q => f(x(q[1])) + ',' + f(y(q[0]))).join(' ')}" fill="none" stroke="var(--m-via)" stroke-width="${f(an[c.t])}" stroke-linecap="round" stroke-linejoin="round"/>`).join('');
  const lado = Math.min(5.4 * k, 20), nombres = {};
  for (const m of B.alrededor(p.lat, p.lng, R * 1.15)) {
    const l = m.l.filter(c => { const a = x(c.lng), b = y(c.lat); return a > -9 && a < W + 9 && b > -9 && b < H + 9; }); if (!l.length) continue;
    s += l.map(c => { const a = x(c.lng), b = y(c.lat); return `<rect x="${f(a - lado / 2)}" y="${f(b - lado / 2)}" width="${f(lado)}" height="${f(lado)}" rx="2.500" fill="var(--m-casa)"/>` + (k > 2.6 && c.c ? `<text x="${f(a)}" y="${f(b + 3.6)}" text-anchor="middle" font-size="${c.c.length > 2 ? 8.500 : 10.500}" fill="var(--m-num)">${esc(c.c.replace('*', ''))}</text>` : ''); }).join('');
    const cx = l.reduce((t, c) => t + x(c.lng), 0) / l.length, cy = l.reduce((t, c) => t + y(c.lat), 0) / l.length; if (l.length > 3) nombres[m.g.n + m.mz] = { t: 'Mz ' + m.mz, x: Math.max(28, Math.min(W - 28, cx)), y: Math.max(18, Math.min(H - 8, cy + 4)) };
  }
  const usados = new Set();
  for (const c of vis) { // un nombre por calle, en su tramo visible más largo
    if (!c.n || usados.has(c.n)) continue; let m = null;
    for (let i = 1; i < c.p.length; i++) { const a = [x(c.p[i - 1][1]), y(c.p[i - 1][0])], b = [x(c.p[i][1]), y(c.p[i][0])], u = (a[0] + b[0]) / 2, v = (a[1] + b[1]) / 2, L = Math.hypot(a[0] - b[0], a[1] - b[1]); if (u > 45 && u < W - 45 && v > 14 && v < H - 14 && (!m || L > m.L)) m = { u, v, L, g: Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI }; }
    if (!m || m.L < 28) continue; usados.add(c.n); let g = m.g; if (g > 90) g -= 180; if (g < -90) g += 180;
    s += `<text transform="translate(${f(m.u)} ${f(m.v + 4)}) rotate(${f(g)})" text-anchor="middle" font-size="12.500" font-weight="600" fill="var(--m-texto)" stroke="var(--m-via)" stroke-width="3" paint-order="stroke">${esc(c.n)}</text>`;
  }
  if (R < 200) s += Object.values(nombres).filter(n => Math.hypot(n.x - W / 2, n.y - H / 2) > 28 && !(n.x < 96 && n.y > H - 44)).slice(0, 40).map(n => `<text x="${f(n.x)}" y="${f(n.y)}" text-anchor="middle" font-size="16" font-weight="700" fill="var(--ruta)" stroke="var(--m-suelo)" stroke-width="4" paint-order="stroke">${esc(n.t)}</text>`).join('');
  const e = String(p.casa || '').replace('*', '').slice(0, 4), r = e.length > 2 ? 19 : 16;
  s += `<circle cx="${W / 2}" cy="${H / 2}" r="${r}" fill="var(--amarillo)" stroke="var(--negro)" stroke-width="3"/>` + (e ? `<text x="${W / 2}" y="${H / 2 + 6}" text-anchor="middle" font-size="17" font-weight="700" fill="var(--negro)" style="font-family:var(--cifra)">${esc(e)}</text>` : `<circle cx="${W / 2}" cy="${H / 2}" r="5" fill="var(--negro)"/>`);
  return `<div class="cro"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Croquis alrededor de ${esc(p.nom || 'la dirección')}, con el norte arriba" style="font-family:var(--titulo)">${s}</svg><button data-a="zoom"><span>${lejos ? 'Acercar' : 'Alejar'}</span></button></div>`;
}
