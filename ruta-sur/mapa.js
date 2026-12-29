// Dibujos del mapa: el viaje completo (canvas) y el croquis de la manzana (SVG).
import { E, faltan, est } from './datos.js?v=4';
const ML = 110574, MG = 110970, LA0 = 4.52, LO0 = -75.7;
const X = lo => (lo - LO0) * MG, Y = la => -(la - LA0) * ML;
const color = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const quieto = matchMedia('(prefers-reduced-motion: reduce)');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let capas = null; // las calles en metros, por categoría: se arman una vez y se reusan
function calles() {
  if (capas) return capas; const r = E.red; capas = [0, 1, 2, 3].map(() => new Path2D());
  for (const w of r.vias) w.p.forEach((k, i) => i ? capas[w.t].lineTo(X(r.LO[k]), Y(r.LA[k])) : capas[w.t].moveTo(X(r.LO[k]), Y(r.LA[k])));
  return capas;
}

export function mapaViaje(cv) {
  const cx = cv.getContext('2d'); let fondo = null, vis = null, marcas = [], tramos = [], cuadro = 0, W = 0, H = 0, dp = 1, C = {};
  const punto = p => [(X(p.lng) - vis.x) * vis.z + W / 2, (Y(p.lat) - vis.y) * vis.z + H / 2 - 18];

  function encuadrar(P) {
    const xs = P.map(p => X(p.lng)), ys = P.map(p => Y(p.lat)), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    vis = { x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: Math.min((W - 64) / Math.max(420, x1 - x0), (H - 104) / Math.max(260, y1 - y0)) };
  }
  let fondoDe = '';
  function pintarFondo() { // las calles se redibujan solo si cambió el encuadre, el tamaño o el tema
    const de = [vis.x, vis.y, vis.z * 1e4, W, H, dp].map(Math.round) + C.suelo; if (fondo && de === fondoDe) return; fondoDe = de; fondo = document.createElement('canvas'); fondo.width = W * dp; fondo.height = H * dp; const g = fondo.getContext('2d'), k = calles(), px = 1 / vis.z;
    g.fillStyle = C.suelo; g.fillRect(0, 0, fondo.width, fondo.height); g.setTransform(vis.z * dp, 0, 0, vis.z * dp, (W / 2 - vis.x * vis.z) * dp, (H / 2 - 18 - vis.y * vis.z) * dp); g.lineCap = g.lineJoin = 'round';
    const an = [13, 10, 7, 4.5].map((m, i) => Math.max(m, [4.2, 3.2, 1.7, .9][i] * px));
    g.strokeStyle = C.borde; for (const t of [2, 1, 0]) { g.lineWidth = an[t] + 1.6 * px; g.stroke(k[t]); } g.strokeStyle = C.via; for (const t of [3, 2, 1, 0]) { g.lineWidth = an[t]; g.stroke(k[t]); }
  }
  function rotulos(P) { // nombres de barrio, donde quepan sin tapar las paradas
    if (!E.B) return; cx.font = '600 14px "Barlow Semi","Arial Narrow",Arial,sans-serif'; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.lineJoin = 'round';
    const cajas = marcas.map(m => [m.x - 15, m.y - 15, m.x + 15, m.y + 15]); cajas.push([0, H - 62, W, H]); let n = 0;
    const via = []; for (const t of tramos) for (let i = 1, d = 0; i < t.q.length; i++) { const a = t.q[i - 1], b = t.q[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]); d += l; if (d > 7 || l > 7) { for (let k = 0; k <= l; k += 7) via.push([a[0] + (b[0] - a[0]) * k / (l || 1), a[1] + (b[1] - a[1]) * k / (l || 1)]); d = 0; } }
    const cerca = b => Math.min(...P.map(p => Math.hypot(X(p.lng) - X(b.p[1]), Y(p.lat) - Y(b.p[0]))));
    for (const b of E.B.barrios.map(b => ({ b, d: cerca(b) })).filter(x => x.d < 900).sort((a, c) => a.d - c.d)) {
      const [x, y] = punto({ lat: b.b.p[0], lng: b.b.p[1] }), w = cx.measureText(b.b.n).width / 2 + 6; if (x - w < 6 || x + w > W - 6 || y < 14 || y > H - 12) continue;
      const q = [x - w, y - 10, x + w, y + 10]; if (cajas.some(c => q[0] < c[2] && q[2] > c[0] && q[1] < c[3] && q[3] > c[1]) || via.some(p => p[0] > q[0] - 3 && p[0] < q[2] + 3 && p[1] > q[1] - 3 && p[1] < q[3] + 3)) continue; cajas.push(q);
      cx.strokeStyle = C.suelo; cx.lineWidth = 4; cx.strokeText(b.b.n, x, y); cx.fillStyle = C.texto; cx.fillText(b.b.n, x, y); if (++n > 7) break;
    }
  }
  function dibujar(t, P) {
    cx.setTransform(1, 0, 0, 1, 0, 0); cx.drawImage(fondo, 0, 0); cx.setTransform(dp, 0, 0, dp, 0, 0); cx.lineCap = cx.lineJoin = 'round';
    const total = tramos.reduce((s, x) => s + x.L, 0), meta = total * t; let va = 0;
    const traza = (x, hasta) => { cx.beginPath(); let d = 0; x.q.forEach((p, i) => { if (!i) return cx.moveTo(p[0], p[1]); const a = x.q[i - 1], l = Math.hypot(p[0] - a[0], p[1] - a[1]); if (d > hasta) return; const f = Math.min(1, l ? (hasta - d) / l : 1); cx.lineTo(a[0] + (p[0] - a[0]) * f, a[1] + (p[1] - a[1]) * f); d += l; }); };
    const orden = tramos.map(x => { const o = { x, h: Math.max(0, Math.min(x.L, meta - va)) }; va += x.L; return o; }).filter(o => o.h > 0);
    for (const [an, c] of [[8.5, () => C.papel], [5, x => x.listo ? C.pasado : C.ruta]]) for (const listo of [true, false]) for (const o of orden) if (!!o.x.listo === listo) { traza(o.x, o.h); cx.lineWidth = an; cx.strokeStyle = c(o.x); cx.stroke(); }
    rotulos(P); const pone = m => {
      const r = m.num ? (m.sig ? 14.5 : 12) : m.listo ? 4.5 : 5.5; cx.beginPath(); cx.arc(m.x, m.y, r, 0, 7); cx.fillStyle = m.sig ? C.amarillo : m.listo ? C.pasado : C.papel; cx.fill(); cx.lineWidth = m.num ? 3 : 2.4; cx.strokeStyle = m.sig ? C.negro : m.listo ? C.papel : C.ruta; cx.stroke();
      if (m.num) { cx.fillStyle = m.sig ? C.negro : C.tinta; cx.font = `700 ${m.sig ? 17 : 15}px "Barlow Cond","Arial Narrow",Arial,sans-serif`; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillText(m.o, m.x, m.y + .5); }
    };
    const ya = marcas.filter(m => t >= 1 || m.d <= meta + 2); ya.filter(m => !m.num).forEach(pone); ya.filter(m => m.num && !m.sig).reverse().forEach(pone); ya.filter(m => m.sig).forEach(pone);
  }
  function pintar(v, animar) {
    cancelAnimationFrame(cuadro); if (!E.red || !v) return; W = cv.clientWidth; H = cv.clientHeight; if (!W || !H) return; dp = Math.min(3, window.devicePixelRatio || 1); cv.width = Math.round(W * dp); cv.height = Math.round(H * dp);
    C = { suelo: color('--m-suelo'), via: color('--m-via'), borde: color('--m-borde'), texto: color('--m-texto'), ruta: color('--ruta'), pasado: color('--pasado'), papel: color('--suelo'), tinta: color('--tinta'), amarillo: color('--amarillo'), negro: color('--negro') };
    const P = v.paradas.filter(p => p.lat); if (!P.length) return; encuadrar(P); pintarFondo();
    const sig = P.find(p => faltan(p).length), ini = E.base || v.ini, L = ini ? [ini, ...P] : P; let d = 0;
    tramos = L.slice(1).map((p, i) => { const q = E.plan.camino(L[i], p).pts.map(z => punto({ lat: z[0], lng: z[1] })); let l = 0; for (let j = 1; j < q.length; j++) l += Math.hypot(q[j][0] - q[j - 1][0], q[j][1] - q[j - 1][1]); return { q, L: l, listo: !faltan(p).length }; });
    marcas = P.map((p, i) => { const k = ini ? i : i - 1; if (k >= 0) d += tramos[k].L; const [x, y] = punto(p); return { id: p.id, o: p.o, x, y, d, listo: !faltan(p).length, sig: p === sig }; });
    const puestos = []; for (const m of [...marcas.filter(m => m.sig), marcas[marcas.length - 1], ...marcas]) if (!m.listo && !m.num && !puestos.some(q => Math.hypot(q.x - m.x, q.y - m.y) < 25)) { m.num = true; puestos.push(m); }
    if (!animar || quieto.matches) return dibujar(1, P);
    const t0 = performance.now(), dur = 950, paso = t => { const f = Math.min(1, (t - t0) / dur); dibujar(1 - Math.pow(1 - f, 2.2), P); if (f < 1) cuadro = requestAnimationFrame(paso); }; cuadro = requestAnimationFrame(paso);
  }
  const toque = (x, y) => { let m = null; for (const k of marcas) { const d = Math.hypot(k.x - x, k.y - y); if (d < 28 && (!m || d < m.d)) m = { d, id: k.id }; } return m && m.id; };
  return { pintar, toque };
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
