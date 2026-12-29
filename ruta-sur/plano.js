// Lo que comparten el mapa del viaje y el de la guía: las calles, los nombres y los dedos.
// Una vista es {x, y, z, br}: centro en metros, píxeles por metro y rumbo que queda hacia arriba.
// (ex, ey) es el punto de la pantalla donde cae ese centro.
(function (raiz) {
  const ML = 110574, MG = 110970, LA0 = 4.52, LO0 = -75.7, R = Math.PI / 180, LETRA = '"Barlow Semi","Arial Narrow","Helvetica Neue",Arial,sans-serif';
  const X = lo => (lo - LO0) * MG, Y = la => (LA0 - la) * ML;
  const ANCHO = [13, 10, 7.5, 4.5], FINO = [4.2, 3.2, 1.7, .9]; // calzada en metros y mínimo en píxeles, de avenida a callejón
  const DIRECTO = 1.1, LOTE = 60; // desde ese acercamiento las calles se dibujan en cada cuadro; más lejos, desde una imagen

  /* ================= la vista ================= */
  const pantalla = (v, ex, ey) => { const th = (v.br || 0) * R, co = Math.cos(th) * v.z, si = Math.sin(th) * v.z; return (x, y) => [ex + (x - v.x) * co + (y - v.y) * si, ey - (x - v.x) * si + (y - v.y) * co]; };
  function correr(v, dx, dy) { const th = (v.br || 0) * R, co = Math.cos(th) / v.z, si = Math.sin(th) / v.z; return { ...v, x: v.x - dx * co + dy * si, y: v.y - dx * si - dy * co }; } // píxeles que se movió el dedo
  function acercar(v, z, dx, dy) { const k = v.z * (1 / v.z - 1 / z); return { ...correr(v, -dx * k, -dy * k), z }; } // (dx, dy): el punto que se queda quieto, medido desde el centro
  function entre(a, b, f) { // de una vista a otra sin que el punto quieto se mueva
    const z = a.z * Math.pow(b.z / a.z, f), g = Math.abs(b.z / a.z - 1) < 1e-3 ? f : (1 / z - 1 / a.z) / (1 / b.z - 1 / a.z); return { ...b, x: a.x + (b.x - a.x) * g, y: a.y + (b.y - a.y) * g, z };
  }

  /* ================= calles y nombres ================= */
  function crear(red, B) {
    if (red.plano) return red.plano; const lim = { x0: 1e9, x1: -1e9, y0: 1e9, y1: -1e9 }, anclas = [];
    const vias = red.vias.map(w => {
      const q = [], c = { t: w.t, n: w.n, q, x0: 1e9, x1: -1e9, y0: 1e9, y1: -1e9 }; for (const k of w.p) { const x = X(red.LO[k]), y = Y(red.LA[k]); q.push(x, y); c.x0 = Math.min(c.x0, x); c.x1 = Math.max(c.x1, x); c.y0 = Math.min(c.y0, y); c.y1 = Math.max(c.y1, y); }
      lim.x0 = Math.min(lim.x0, c.x0); lim.x1 = Math.max(lim.x1, c.x1); lim.y0 = Math.min(lim.y0, c.y0); lim.y1 = Math.max(lim.y1, c.y1);
      if (w.n) for (let j = 2, L = 0, sig = 40; j < q.length; j += 2) { const dx = q[j] - q[j - 2], dy = q[j + 1] - q[j - 1], m = Math.hypot(dx, dy); if (L + m / 2 >= sig && m > 14) { anclas.push({ n: w.n, t: w.t, x: q[j] - dx / 2, y: q[j + 1] - dy / 2, g: Math.atan2(dy, dx) }); sig = L + m + 140; } L += m; }
      return c;
    });
    anclas.sort((a, b) => a.t - b.t); // las avenidas se nombran primero
    let cerca = { x: 1e9, y: 0, r: 0 };
    function juntar(x, y, r) { // lo que hay alrededor; se guarda mientras la vista no cambie mucho
      if (Math.hypot(cerca.x - x, cerca.y - y) < 60 && cerca.r >= r && cerca.r < r * 2.6) return cerca; r *= 1.12; const q = r + 90, v = [[], [], [], []];
      for (const w of vias) if (w.x0 < x + q && w.x1 > x - q && w.y0 < y + q && w.y1 > y - q) v[w.t].push(w);
      return cerca = { x, y, r, v, m: B && q < 900 ? B.alrededor(LA0 - y / ML, LO0 + x / MG, q) : [], a: anclas.filter(a => Math.abs(a.x - x) < q && Math.abs(a.y - y) < q) };
    }
    const radio = (v, W, H, ex, ey) => Math.hypot(Math.max(ex, W - ex), Math.max(ey, H - ey)) / v.z;

    function base(cx, v, W, H, ex, ey, dp, C) { // suelo, casas y calles
      const z = v.z, th = (v.br || 0) * R, co = Math.cos(th) * z * dp, si = Math.sin(th) * z * dp, q = juntar(v.x, v.y, radio(v, W, H, ex, ey));
      cx.setTransform(1, 0, 0, 1, 0, 0); cx.fillStyle = C.suelo; cx.fillRect(0, 0, Math.ceil(W * dp), Math.ceil(H * dp)); cx.setTransform(co, -si, si, co, ex * dp, ey * dp); cx.lineCap = cx.lineJoin = 'round';
      if (z > .9) { cx.fillStyle = C.casa; for (const m of q.m) for (const c of m.l) cx.fillRect(X(c.lng) - v.x - 2.6, Y(c.lat) - v.y - 2.6, 5.2, 5.2); }
      const raya = l => { for (let i = 0; i < l.length; i += LOTE) { cx.beginPath(); for (let k = i; k < l.length && k < i + LOTE; k++) { const p = l[k].q; cx.moveTo(p[0] - v.x, p[1] - v.y); for (let j = 2; j < p.length; j += 2) cx.lineTo(p[j] - v.x, p[j + 1] - v.y); } cx.stroke(); } };
      const an = ANCHO.map((m, t) => Math.max(m, FINO[t] / z)), filo = Math.max(1.6, Math.min(5, 2.2 * z)) / z;
      cx.strokeStyle = C.borde; for (let t = z > .5 ? 3 : 2; t >= 0; t--) { cx.lineWidth = an[t] + filo; raya(q.v[t]); }
      cx.strokeStyle = C.via; for (let t = 3; t >= 0; t--) { cx.lineWidth = an[t]; raya(q.v[t]); }
      if (z > 2.3) { // el número de cada casa
        const T = pantalla(v, ex, ey); cx.setTransform(dp, 0, 0, dp, 0, 0); cx.font = `600 ${Math.max(10.5, Math.min(18, 3.7 * z))}px ${LETRA}`; cx.fillStyle = C.num; cx.textAlign = 'center'; cx.textBaseline = 'middle';
        for (const m of q.m) for (const c of m.l) { if (!c.c) continue; const [x, y] = T(X(c.lng), Y(c.lat)); if (x > -9 && y > -9 && x < W + 9 && y < H + 9) cx.fillText(c.c.replace('*', ''), x, y); }
      }
    }
    function rotulo(cx, t, x, y, g, letra, color, C, alto = 10) { // alto: el de la placa que tapa lo de atrás
      cx.save(); cx.translate(x, y); cx.rotate(g); cx.font = letra; cx.lineWidth = 4; cx.lineJoin = 'round'; cx.strokeStyle = cx.fillStyle = C.suelo; const w = cx.measureText(t).width; cx.fillRect(-w / 2 - (alto > 10 ? 4 : 0), -alto / 2, w + (alto > 10 ? 8 : 0), alto); cx.strokeText(t, 0, 0); cx.fillStyle = color; cx.fillText(t, 0, 0); cx.restore(); }
    // puestos: cajas ya ocupadas [centro x, centro y, medio ancho, medio alto]; barrios: [{n, x, y}] en orden de importancia; evita: puntos por donde pasa la ruta; lugares: paradas con nombre, en píxeles [{n, x, y, r}]
    function nombres(cx, v, W, H, ex, ey, dp, C, puestos, barrios = [], evita = [], lugares = []) {
      const z = v.z, T = pantalla(v, ex, ey), hasta = z < .22 ? -1 : z < .4 ? 0 : z < .7 ? 1 : z < 1.2 ? 2 : 3; cx.setTransform(dp, 0, 0, dp, 0, 0); cx.textAlign = 'center'; cx.textBaseline = 'middle';
      const cabe = (x, y, w, h) => { if (x - w < 3 || x + w > W - 3 || y - h < 3 || y + h > H - 3) return false; for (const p of puestos) if (Math.abs(p[0] - x) < p[2] + w && Math.abs(p[1] - y) < p[3] + h) return false; return puestos.push([x, y, w, h]); };
      for (const l of lugares) { cx.font = `700 15px ${LETRA}`; const w = cx.measureText(l.n).width / 2 + 5; for (const y of [l.y + l.r + 11, l.y - l.r - 11]) if (cabe(l.x, y, w, 9)) { rotulo(cx, l.n, l.x, y, 0, `700 15px ${LETRA}`, C.tinta, C, z > 2.3 ? 20 : 10); break; } }
      if (z < 1.05) { cx.font = `600 14px ${LETRA}`; let n = 0, tope = Math.max(8, W * H / 13000); for (const b of barrios) { const [x, y] = T(b.x, b.y); if (x < 0 || y < 0 || x > W || y > H) continue; const w = cx.measureText(b.n).width / 2 + 6; if (evita.some(p => Math.abs(p[0] - x) < w + 3 && Math.abs(p[1] - y) < 13) || !cabe(x, y, w, 10)) continue; rotulo(cx, b.n, x, y, 0, `600 14px ${LETRA}`, C.txt, C); if (++n >= tope) break; } }
      const q = hasta < 0 ? null : juntar(v.x, v.y, radio(v, W, H, ex, ey)); if (!q) return;
      const ya = {}; for (const a of q.a) { // la misma calle no se repite muy cerca
        if (a.t > hasta) break; const [x, y] = T(a.x, a.y); if (x < 0 || y < 0 || x > W || y > H || (ya[a.n] || []).some(p => Math.hypot(p[0] - x, p[1] - y) < 130)) continue;
        let g = a.g - (v.br || 0) * R; g = Math.atan2(Math.sin(g), Math.cos(g)); if (g > Math.PI / 2) g -= Math.PI; if (g < -Math.PI / 2) g += Math.PI; const w = a.n.length * 3.4 + 8;
        if (cabe(x, y, Math.abs(Math.cos(g)) * w + 9, Math.abs(Math.sin(g)) * w + 9)) { rotulo(cx, a.n, x, y, g, `600 14.5px ${LETRA}`, C.txt, C); (ya[a.n] = ya[a.n] || []).push([x, y]); }
      }
      if (z > 1.6) { // de cerca, a cada calle que se ve sin nombre se le pone en su tramo visible más largo
        const m = {}; for (const l of q.v) for (const w of l) { if (!w.n || ya[w.n]) continue; for (let j = 2; j < w.q.length; j += 2) { const c = recorte(T(w.q[j - 2], w.q[j - 1]), T(w.q[j], w.q[j + 1]), W, H); if (c && (!m[w.n] || c.L > m[w.n].L)) m[w.n] = c; } }
        for (const n in m) { const { x, y, L } = m[n], w = n.length * 3.4 + 8; let g = m[n].g; if (g > Math.PI / 2) g -= Math.PI; if (g < -Math.PI / 2) g += Math.PI; if (L > w * 1.4 && cabe(x, y, Math.abs(Math.cos(g)) * w + 9, Math.abs(Math.sin(g)) * w + 9)) rotulo(cx, n, x, y, g, `600 14.5px ${LETRA}`, C.txt, C); }
      }
      if (z > 1.05) for (const m of q.m) { if (m.l.length < 4) continue; const [x, y] = T(X(m.lng), Y(m.lat)); if (cabe(x, y, 24, 10)) rotulo(cx, 'Mz ' + m.mz, x, y, 0, `700 16px ${LETRA}`, C.ruta, C, z > 2.3 ? 21 : 10); }
    }

    // De lejos hay miles de calles: se dibujan una vez en una imagen más grande que la pantalla y esa imagen se corre, se gira y se estira.
    // Se rehace cuando no alcanza a cubrir, cuando ya se ve borrosa o cuando el mapa se queda quieto.
    function lamina() {
      const im = document.createElement('canvas'), g = im.getContext('2d'); let f = null;
      const lugar = (v, ex, ey) => { const [a, b] = pantalla(v, ex, ey)(f.x, f.y), d = ((v.br || 0) - (f.br || 0)) * R; return { s: v.z / f.z, a, b, co: Math.cos(d), si: Math.sin(d) }; };
      function sirve(v, W, H, ex, ey, max) { // las cuatro esquinas de la pantalla caen dentro de la imagen
        const { s, a, b, co, si } = lugar(v, ex, ey); return s > .62 && s < max && [[0, 0], [W, 0], [0, H], [W, H]].every(([x, y]) => { const p = (x - a) / s, q = (y - b) / s, u = f.ex + p * co - q * si, w = f.ey + p * si + q * co; return u > -1 && w > -1 && u < f.w + 1 && w < f.h + 1; });
      }
      function pinta(cx, v, W, H, ex, ey, dp, C, { sigue, meta, anda } = {}) { // sigue: se está moviendo hacia meta o con los dedos; anda: va contigo y gira
        const igual = f && f.C === C.suelo && f.dp === dp && f.W === W && f.H === H, va = sigue && meta && meta.z <= v.z * 1.02 ? meta : v, ah = performance.now(); // si se está alejando, sirve la imagen del punto de llegada
        const vieja = !igual || (anda ? !sirve(v, W, H, ex, ey, 1.4) : sigue ? !sirve(va, W, H, ex, ey, meta ? 2.6 : 1.7) && ah - f.fin > 160 : !sirve(v, W, H, ex, ey, 1.7) || Math.abs(v.z / f.z - 1) > .015 || Math.abs((v.br || 0) - (f.br || 0)) > .01);
        if (vieja) {
          const w = Math.round(W * 1.5), h = Math.round(H * 1.5), nx = ex + (w - W) / 2, ny = ey + (h - H) / 2; if (im.width !== Math.round(w * dp) || im.height !== Math.round(h * dp)) { im.width = Math.round(w * dp); im.height = Math.round(h * dp); }
          base(g, va, w, h, nx, ny, dp, C); f = { x: va.x, y: va.y, z: va.z, br: va.br, w, h, W, H, ex: nx, ey: ny, dp, C: C.suelo, fin: ah };
        }
        const { s, a, b, co, si } = lugar(v, ex, ey); cx.setTransform(1, 0, 0, 1, 0, 0); cx.fillStyle = C.suelo; cx.fillRect(0, 0, Math.ceil(W * dp), Math.ceil(H * dp));
        if (Math.abs(s - 1) < 1e-4 && Math.abs(si) < 1e-4) return cx.drawImage(im, Math.round((a - f.ex) * dp), Math.round((b - f.ey) * dp));
        const k = s * dp; cx.setTransform(co * k, -si * k, si * k, co * k, a * dp, b * dp); cx.drawImage(im, -f.ex, -f.ey, f.w, f.h);
      }
      return { pinta };
    }
    return red.plano = { base, nombres, lamina, lim, DIRECTO };
  }
  function recorte(a, b, W, H) { // la parte de un tramo que cae dentro de la pantalla
    let t0 = 0, t1 = 1; const dx = b[0] - a[0], dy = b[1] - a[1]; for (const [p, q] of [[-dx, a[0] - 14], [dx, W - 14 - a[0]], [-dy, a[1] - 14], [dy, H - 14 - a[1]]]) { if (!p) { if (q < 0) return null; continue; } const r = q / p; if (p < 0) t0 = Math.max(t0, r); else t1 = Math.min(t1, r); if (t0 >= t1) return null; }
    return { x: a[0] + dx * (t0 + t1) / 2, y: a[1] + dy * (t0 + t1) / 2, L: Math.hypot(dx, dy) * (t1 - t0), g: Math.atan2(dy, dx) };
  }
  function muestras(q, T, W, H, salen = []) { // puntos cada 7 px de una línea, solo donde se ve
    for (let i = 1, d = 7, a = T(q[0][0], q[0][1]); i < q.length; i++) { const b = T(q[i][0], q[i][1]), l = Math.hypot(b[0] - a[0], b[1] - a[1]); d += l; if (d >= 7) { if (Math.max(a[0], b[0]) > 0 && Math.min(a[0], b[0]) < W && Math.max(a[1], b[1]) > 0 && Math.min(a[1], b[1]) < H) for (let k = 0; k <= l; k += 7) { const x = a[0] + (b[0] - a[0]) * k / (l || 1), y = a[1] + (b[1] - a[1]) * k / (l || 1); if (x > 0 && y > 0 && x < W && y < H) salen.push([x, y]); } d = 0; } a = b; }
    return salen;
  }
  const numerar = (l, sep = 25) => { const ya = []; for (const m of l) { m.num = !ya.some(q => Math.hypot(q.sx - m.sx, q.sy - m.sy) < sep); if (m.num) ya.push(m); } }; // donde se amontonan, solo la primera lleva número

  /* ================= los dedos ================= */
  // Uno mueve, dos acercan, dos toques seguidos acercan ahí. También la rueda del ratón.
  // op: arrastra(tipo) ¿un dedo mueve el mapa?, mueve(dx, dy), escala(f, x, y, dx, dy), doble(x, y), toca(x, y), pulsa(x, y) o pulsa(), empieza(), termina(), rueda(ev) ¿la rueda es del mapa?
  function gestos(el, op) {
    const D = new Map(), quieto = matchMedia('(prefers-reduced-motion: reduce)'); let ini = null, movio = false, varios = false, antes = null, ultimo = null, rastro = [], impulso = 0, relojR = 0;
    const lugar = e => { const r = el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }, llama = (f, ...a) => op[f] && op[f](...a);
    const centro = () => { const [a, b = a] = [...D.values()]; return { n: Math.min(2, D.size), x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, d: Math.hypot(a[0] - b[0], a[1] - b[1]) }; };
    el.addEventListener('pointerdown', e => {
      if (e.button) return; cancelAnimationFrame(impulso); impulso = 0; const p = lugar(e); D.set(e.pointerId, p); try { el.setPointerCapture(e.pointerId); } catch { }
      if (D.size === 1) { ini = { p, t: e.timeStamp }; movio = varios = false; llama('empieza'); llama('pulsa', ...p); } else { movio = varios = true; llama('pulsa'); } rastro = []; antes = centro();
    });
    el.addEventListener('pointermove', e => {
      if (!D.has(e.pointerId)) return; D.set(e.pointerId, lugar(e)); const c = centro();
      if (!movio) { const dx = c.x - ini.p[0], dy = c.y - ini.p[1], l = Math.hypot(dx, dy); if (l < 8) return; movio = true; antes = { ...c, x: ini.p[0] + dx * 8 / l, y: ini.p[1] + dy * 8 / l }; llama('pulsa'); }
      if (c.n > 1) { if (antes.d > 12 && c.d > 12) llama('escala', c.d / antes.d, c.x, c.y, c.x - antes.x, c.y - antes.y); } else if (op.arrastra(e.pointerType)) { llama('mueve', c.x - antes.x, c.y - antes.y); rastro.push([e.timeStamp, c.x, c.y]); }
      antes = c;
    });
    const sube = e => {
      if (!D.delete(e.pointerId)) return; if (D.size) { antes = centro(); rastro = []; return; }
      if (e.type === 'pointerup' && !movio && e.timeStamp - ini.t < 500) {
        const [x, y] = ini.p, t = e.timeStamp; if (ultimo && t - ultimo.t < 340 && Math.hypot(ultimo.x - x, ultimo.y - y) < 44) { clearTimeout(ultimo.id); ultimo = null; llama('pulsa'); llama('doble', x, y); }
        else ultimo = { t, x, y, id: setTimeout(() => { ultimo = null; llama('pulsa'); llama('toca', x, y); }, 250) };
      } else llama('pulsa');
      const r = rastro.filter(p => e.timeStamp - p[0] < 90), a = r[0], b = r[r.length - 1], dt = r.length > 1 ? b[0] - a[0] : 0; let vx = dt ? (b[1] - a[1]) / dt : 0, vy = dt ? (b[2] - a[2]) / dt : 0;
      if (varios || Math.hypot(vx, vy) < .25 || quieto.matches) return llama('termina');
      let t0 = performance.now(); const sigue = t => { const d = Math.min(50, Math.max(0, t - t0)); t0 = t; llama('mueve', vx * d, vy * d); const k = Math.exp(-d / 170); vx *= k; vy *= k; if (Math.hypot(vx, vy) > .03) impulso = requestAnimationFrame(sigue); else { impulso = 0; llama('termina'); } }; impulso = requestAnimationFrame(sigue);
    };
    el.addEventListener('pointerup', sube); el.addEventListener('pointercancel', sube);
    // sin esto el celular desplaza o amplía la página entera
    const propio = e => { if ((e.touches.length > 1 || op.arrastra('touch')) && e.cancelable) e.preventDefault(); }; el.addEventListener('touchstart', propio, { passive: false }); el.addEventListener('touchmove', propio, { passive: false }); el.addEventListener('gesturestart', e => e.preventDefault());
    el.addEventListener('wheel', e => { if (op.rueda && !op.rueda(e)) return; e.preventDefault(); const d = e.deltaY * (e.deltaMode ? 16 : 1); llama('escala', Math.exp(-Math.max(-120, Math.min(120, d)) * (e.ctrlKey ? .01 : .0022)), ...lugar(e), 0, 0); clearTimeout(relojR); relojR = setTimeout(() => llama('termina'), 170); }, { passive: false });
  }
  const corto = n => n.replace(/^.*?, (?=Mz )/, '').replace(/^Conjunto (Residencial )?/, ''); // en el mapa sobra el barrio, que ya está escrito
  raiz.Plano = { corto, crear, gestos, pantalla, correr, acercar, entre, muestras, numerar, X, Y };
})(window);
