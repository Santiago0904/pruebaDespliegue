// Guía propia: calcula el camino por las calles de Armenia y acompaña parada por parada.
// Red: OpenStreetMap (red.json). Funciona con el GPS del celular o como simulación.
(function (raiz) {
  const ML = 110574, MG = 110970, R = Math.PI / 180;
  const metros = (a, b, c, d) => Math.hypot((a - c) * ML, (b - d) * MG);
  const rumbo = (a, b, c, d) => (Math.atan2((d - b) * MG, (c - a) * ML) / R + 360) % 360;
  const giro = (a, b) => ((b - a + 540) % 360) - 180; // positivo: a la derecha
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const VEL = [32, 24, 17, 11], NV = { K: 'Carrera ', C: 'Calle ', D: 'Diagonal ', T: 'Transversal ', A: 'Avenida ' };

  /* ================= red de calles ================= */
  function crearRed(J) {
    const LA = [], LO = []; let a = 0, b = 0;
    J.nodos.split(';').forEach((x, i) => { const c = x.indexOf(','), p = +x.slice(0, c), q = +x.slice(c + 1); a = i ? a + p : p; b = i ? b + q : q; LA.push(4.48 + a / 1e5); LO.push(-75.73 + b / 1e5); });
    const n = LA.length, sal = Array.from({ length: n }, () => []), ent = Array.from({ length: n }, () => []), E = [], S = [], vias = [];
    for (const [nom, t, o, ids] of J.vias) {
      let k = 0; const p = ids.split(';').map((x, i) => k = i ? k + +x : +x), glor = o === 3, dir = glor ? 1 : o, w = vias.length;
      vias.push({ n: nom, t, dir, p });
      for (let i = 1; i < p.length; i++) {
        const u = p[i - 1], v = p[i], m = metros(LA[u], LO[u], LA[v], LO[v]); if (m < .3) continue;
        const s = { u, v, e1: -1, e2: -1, w }, tt = m / (VEL[t] / 3.6), br = rumbo(LA[u], LO[u], LA[v], LO[v]);
        if (dir >= 0) { s.e1 = E.length; E.push({ a: u, b: v, m, t: tt, w, br, glor }); sal[u].push(s.e1); ent[v].push(s.e1); }
        if (dir <= 0) { s.e2 = E.length; E.push({ a: v, b: u, m, t: tt, w, br: (br + 180) % 360, glor }); sal[v].push(s.e2); ent[u].push(s.e2); }
        S.push(s);
      }
    }
    // solo la parte bien conectada, para no quedar en calles sueltas
    const corre = (o, G, k) => { const z = new Uint8Array(n), pila = [o]; z[o] = 1; while (pila.length) for (const e of G[pila.pop()]) { const y = E[e][k]; if (!z[y]) { z[y] = 1; pila.push(y); } } return z; };
    let ok = null, mejor = 0;
    for (let i = 0; i < 30 && mejor < n * .5; i++) { const o = vias[Math.floor(i * vias.length / 30)].p[0], x = corre(o, sal, 'b'), y = corre(o, ent, 'a'); let c = 0; for (let j = 0; j < n; j++) if (x[j] &= y[j]) c++; if (c > mejor) { mejor = c; ok = x; } }
    const G = new Map(), K = .001, llave = (i, j) => i * 1e6 + j;
    S.forEach((s, i) => { if (!ok[s.u] || !ok[s.v]) return; const y0 = Math.floor(Math.min(LA[s.u], LA[s.v]) / K), y1 = Math.floor(Math.max(LA[s.u], LA[s.v]) / K), x0 = Math.floor(Math.min(LO[s.u], LO[s.v]) / K), x1 = Math.floor(Math.max(LO[s.u], LO[s.v]) / K); for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const q = llave(y, x); (G.get(q) || G.set(q, []).get(q)).push(i); } });

    function pegar(la, lo, via, rum) {
      const quiere = via ? NV[via[0]] + via.slice(1) : '', cy = Math.floor(la / K), cx = Math.floor(lo / K); let m = null, mv = null; const vistos = new Set();
      for (let r = 0; r <= 6; r++) {
        for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
          if (Math.max(Math.abs(x), Math.abs(y)) !== r) continue;
          for (const i of G.get(llave(cy + y, cx + x)) || []) {
            if (vistos.has(i)) continue; vistos.add(i); const s = S[i], ax = (LO[s.u] - lo) * MG, ay = (LA[s.u] - la) * ML, bx = (LO[s.v] - lo) * MG, by = (LA[s.v] - la) * ML, dx = bx - ax, dy = by - ay;
            const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1))), d = Math.hypot(ax + dx * t, ay + dy * t); let c = d;
            if (rum != null) { const e = s.e1 >= 0 ? E[s.e1] : E[s.e2], g = Math.abs(giro(e.br, rum)), f = s.e1 >= 0 && s.e2 >= 0 ? Math.min(g, 180 - g) : g; c += f > 50 ? 18 : 0; }
            const q = { s: i, t, d, c, lat: LA[s.u] + (LA[s.v] - LA[s.u]) * t, lng: LO[s.u] + (LO[s.v] - LO[s.u]) * t };
            if (!m || c < m.c) m = q; if (quiere && d < 170 && vias[s.w].n === quiere && (!mv || d < mv.d)) mv = q;
          }
        }
        if (m && r >= 1 && m.d < r * 100 && (!quiere || r >= 2)) break;
      }
      return mv || m;
    }

    // cola de prioridad y costo de cada giro (en segundos)
    function cola() {
      const h = [];
      return { h, mete(c, e) { h.push([c, e]); let i = h.length - 1; while (i) { const p = (i - 1) >> 1; if (h[p][0] <= h[i][0]) break; const t = h[p]; h[p] = h[i]; h[i] = t; i = p; } },
        saca() { const r = h[0], u = h.pop(); if (h.length) { h[0] = u; let i = 0; for (; ;) { let c = 2 * i + 1; if (c >= h.length) break; if (c + 1 < h.length && h[c + 1][0] < h[c][0]) c++; if (h[i][0] <= h[c][0]) break; const t = h[c]; h[c] = h[i]; h[i] = t; i = c; } } return r; } };
    }
    const cruce = (e, f) => { if (E[f].b === E[e].a) return 35; const x = giro(E[e].br, E[f].br), y = Math.abs(x); return y > 140 ? 20 : y > 55 ? (x < 0 ? 7 : 4) : y > 25 ? 1.5 : 0; };

    // segundos desde A hasta cada punto de la lista, de una sola pasada
    function tiempos(A, L) {
      const out = L.map(() => Infinity), s = pegar(A.lat, A.lng); if (!s) return out;
      const metas = new Map(), Ss = S[s.s], D = new Float64Array(E.length).fill(1e12), { h, mete, saca } = cola(); let faltan = 0;
      L.forEach((b, i) => {
        const g = b && b.lat ? pegar(b.lat, b.lng) : null; if (!g) return; const Sg = S[g.s];
        if (s.s === g.s) { const e = Sg.e1 >= 0 && g.t >= s.t ? Sg.e1 : Sg.e2 >= 0 && g.t <= s.t ? Sg.e2 : -1; if (e >= 0) { out[i] = Math.abs(g.t - s.t) * E[e].t; return; } }
        faltan++; for (const [e, q] of [[Sg.e1, g.t], [Sg.e2, 1 - g.t]]) if (e >= 0) (metas.get(e) || metas.set(e, []).get(e)).push([i, q]);
      });
      if (!faltan) return out;
      for (const [e, q] of [[Ss.e1, 1 - s.t], [Ss.e2, s.t]]) if (e >= 0) { D[e] = q * E[e].t; mete(D[e], e); }
      const pide = [...new Set([...metas.values()].flat().map(x => x[0]))];
      for (let n = 0; h.length; n++) {
        const [c, e] = saca(); if (c > D[e]) continue;
        if (!(n & 63) && pide.every(i => out[i] <= c)) break;
        for (const f of sal[E[e].b]) {
          if (!ok[E[f].b]) continue; const x = c + cruce(e, f), m = metas.get(f);
          if (m) for (const [i, q] of m) out[i] = Math.min(out[i], x + q * E[f].t);
          const y = x + E[f].t; if (y < D[f]) { D[f] = y; mete(y, f); }
        }
      }
      return out;
    }

    // camino más rápido entre dos puntos, contando lo que cuesta cada giro
    function trazar(A, B, op = {}) {
      const s = pegar(A.lat, A.lng, '', op.rumbo), g = pegar(B.lat, B.lng, op.via); if (!s || !g) return null;
      const Ss = S[s.s], Sg = S[g.s], D = new Float64Array(E.length).fill(1e12), P = new Int32Array(E.length).fill(-1), { h, mete, saca } = cola();
      let fin = 1e12, fe = -1, fp = -1, directo = null;
      const ini = (e, q) => { if (e < 0) return; let c = q * E[e].t; if (op.rumbo != null && Math.abs(giro(op.rumbo, E[e].br)) > 100) c += 30; D[e] = c; mete(c, e); };
      if (s.s === g.s) { if (Ss.e1 >= 0 && g.t >= s.t) directo = Ss.e1; else if (Ss.e2 >= 0 && g.t <= s.t) directo = Ss.e2; }
      if (directo === null) {
        ini(Ss.e1, 1 - s.t); ini(Ss.e2, s.t);
        while (h.length) {
          const [c, e] = saca(); if (c > D[e]) continue; if (c >= fin) break;
          for (const f of sal[E[e].b]) {
            if (!ok[E[f].b]) continue; const x = c + cruce(e, f);
            if (f === Sg.e1 || f === Sg.e2) { const y = x + (f === Sg.e1 ? g.t : 1 - g.t) * E[f].t; if (y < fin) { fin = y; fe = f; fp = e; } }
            const y = x + E[f].t; if (y < D[f]) { D[f] = y; P[f] = e; mete(y, f); }
          }
        }
        if (fe < 0) return null;
      }
      const L = []; if (directo !== null) L.push(directo); else { for (let e = fp; e >= 0; e = P[e]) L.unshift(e); L.push(fe); }
      const pts = [[s.lat, s.lng]]; for (let i = 0; i < L.length - 1; i++) pts.push([LA[E[L[i]].b], LO[E[L[i]].b]]); pts.push([g.lat, g.lng]);
      const ac = [0]; for (let i = 1; i < pts.length; i++) ac.push(ac[i - 1] + metros(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1]));
      const camino = { pts, ac, m: ac[ac.length - 1], t: directo !== null ? Math.abs(g.t - s.t) * E[directo].t : fin, giros: [], cruces: [], fin: { lat: g.lat, lng: g.lng } };
      /* instrucciones */
      const nom = i => { for (let j = i, d = 0; j < L.length && d < 70; d += E[L[j]].m, j++) if (vias[E[L[j]].w].n) return vias[E[L[j]].w].n; return ''; };
      const br = (d, k) => { const p = en(camino, Math.max(0, Math.min(camino.m, d))), q = en(camino, Math.max(0, Math.min(camino.m, d + k))); return k > 0 ? rumbo(p.lat, p.lng, q.lat, q.lng) : rumbo(q.lat, q.lng, p.lat, p.lng); };
      const ramas = i => { const e = E[L[i]], f = E[L[i + 1]], m = new Map(); for (const x of sal[e.b]) if (E[x].b !== e.a && E[x].b !== f.b) m.set(E[x].b, { b: E[x].br, w: E[x].w }); for (const x of ent[e.b]) if (E[x].a !== e.a && E[x].a !== f.b && !m.has(E[x].a)) m.set(E[x].a, { b: (E[x].br + 180) % 360, w: E[x].w }); return [...m.values()]; };
      for (let i = 0; i < L.length - 1; i++) { const en0 = br(ac[i + 1], -13); for (const o of ramas(i)) { if (vias[o.w].t > 2 || E[L[i]].glor) continue; const x = giro(en0, o.b), l = x > 30 && x < 150 ? 1 : x < -30 && x > -150 ? -1 : 0; if (l && !camino.cruces.some(c => c.l === l && ac[i + 1] - c.d < 14)) camino.cruces.push({ d: ac[i + 1], l }); } }
      let gs = [];
      for (let i = 0; i < L.length - 1; i++) {
        const e = E[L[i]], f = E[L[i + 1]], v = e.b, d = ac[i + 1];
        if (f.glor && !e.glor) { let j = i + 1; const salidas = []; while (j < L.length && E[L[j]].glor) { if (sal[E[L[j]].b].some(x => !E[x].glor)) salidas.push(ac[j + 1]); j++; } gs.push({ d, df: ac[j], salidas, t: 'glor', sale: Math.max(1, salidas.length), ang: giro(br(d, -14), j < L.length ? br(ac[j], 14) : br(d, 14)), calle: nom(j) }); i = j - 1; continue; }
        const vec = new Set([...sal[v].map(x => E[x].b), ...ent[v].map(x => E[x].a)]), x = giro(br(d, -13), br(d, 13)), y = Math.abs(x), n1 = vias[e.w].n, n2 = vias[f.w].n;
        if (f.b === e.a) { gs.push({ d, t: 'u', ang: 180, calle: '' }); continue; }
        if (vec.size < 3) continue;
        const recto = sal[v].some(z => z !== L[i + 1] && E[z].b !== e.a && Math.abs(giro(e.br, E[z].br)) < Math.min(35, y - 5));
        const final = !ramas(i).some(o => Math.abs(giro(br(d, -13), o.b)) < 38);
        if (y >= 50) gs.push({ d, t: y > 160 ? 'u' : x > 0 ? 'der' : 'izq', ang: x, calle: nom(i + 1), final });
        else if (y >= 24 && recto) gs.push({ d, t: x > 0 ? 'leveder' : 'leveizq', ang: x, calle: n1 !== n2 ? nom(i + 1) : '' });
      }
      for (let i = 1; i < gs.length; i++) { // dos giros pegados son uno solo
        const p = gs[i - 1], q = gs[i]; if (q.d - p.d > 17 || p.t === 'glor' || q.t === 'glor') continue;
        const z = p.ang + q.ang; gs.splice(i - 1, 2, ...(Math.abs(z) < 24 ? [] : [{ d: p.d, t: Math.abs(z) > 150 ? 'u' : Math.abs(z) < 50 ? (z > 0 ? 'leveder' : 'leveizq') : z > 0 ? 'der' : 'izq', ang: z, calle: q.calle, final: false }])); i = Math.max(0, i - 2);
      }
      const ult = pts.length > 1 ? rumbo(...pts[pts.length - 2], ...pts[pts.length - 1]) : 0, cl = B.clat || B.lat, cg = B.clng || B.lng, haciaP = rumbo(g.lat, g.lng, cl, cg), sep = metros(g.lat, g.lng, cl, cg);
      gs = gs.filter(q => q.d < camino.m - 6 || q.t === 'glor');
      gs.push({ d: camino.m, t: 'fin', ang: 0, calle: '', sep, lado: sep > 4 ? (giro(ult, haciaP) > 0 ? 'a la derecha' : 'a la izquierda') : '' });
      camino.giros = gs; return camino;
    }
    return { LA, LO, vias, pegar, trazar, tiempos, S, E };
  }
  function en(c, d) { // punto del camino a d metros
    const a = c.ac; let i = 1, j = a.length - 1; while (i < j) { const k = (i + j) >> 1; if (a[k] < d) i = k + 1; else j = k; }
    const p = c.pts[i - 1], q = c.pts[i], L = a[i] - a[i - 1], t = L ? Math.max(0, Math.min(1, (d - a[i - 1]) / L)) : 1; return { lat: p[0] + (q[0] - p[0]) * t, lng: p[1] + (q[1] - p[1]) * t, i };
  }
  function proyectar(c, la, lo, desde, hasta) { // punto del camino más cercano a la posición
    let m = { d: 0, off: 1e9 };
    for (let i = 1; i < c.pts.length; i++) { if (c.ac[i] < desde || c.ac[i - 1] > hasta) continue; const ax = (c.pts[i - 1][1] - lo) * MG, ay = (c.pts[i - 1][0] - la) * ML, dx = (c.pts[i][1] - c.pts[i - 1][1]) * MG, dy = (c.pts[i][0] - c.pts[i - 1][0]) * ML, t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1))), o = Math.hypot(ax + dx * t, ay + dy * t); if (o < m.off) m = { d: c.ac[i - 1] + (c.ac[i] - c.ac[i - 1]) * t, off: o }; }
    return m;
  }
  const ORDS = ['', 'primera', 'segunda', 'tercera', 'cuarta', 'quinta', 'sexta'];
  const frase = g => ({ der: 'Gira a la derecha', izq: 'Gira a la izquierda', leveder: 'Sigue por la derecha', leveizq: 'Sigue por la izquierda', u: 'Da la vuelta', glor: 'En la glorieta, toma la ' + (ORDS[g.sale] || g.sale + 'ª') + ' salida', fin: 'Llegas a la parada' }[g.t]);
  const larga = m => m >= 1000 ? (m / 1000).toFixed(1).replace('.', ',') + ' km' : (m >= 100 ? Math.round(m / 50) * 50 : Math.max(10, Math.round(m / 10) * 10)) + ' m';
  const dicho = m => { if (m >= 950) { const t = Math.round(m / 100) * 100, k = Math.floor(t / 1000), q = t % 1000; return (k === 1 ? 'un kilómetro' : k + ' kilómetros') + (q ? ' y ' + q + ' metros' : ''); } return (m >= 100 ? Math.round(m / 50) * 50 : Math.max(10, Math.round(m / 10) * 10)) + ' metros'; };
  const hablado = t => String(t || '').replace(/\bMz\b\.?\s*/gi, 'manzana ').replace(/ Casa\b/g, ', casa').replace(/\bApto\b\.?/gi, 'apartamento').replace(/\bTo\b\.?(?= \d)/g, 'torre').replace(/\bBq\b/g, 'bloque').replace(/\s*#\s*/g, ' número ').replace(/(\d[A-Z]?)\s*-\s*0(\d)\b/g, '$1, cero $2').replace(/(\d[A-Z]?)\s*-\s*(\d)/g, '$1, $2').replace(/\s+,/g, ',');
  const digitos = u => u ? String(u).split('').join(', ') : 'sin serial legible';
  const ANIMO = ['Vas bien.', 'Bien.', 'Eso es.'];
  const VEZ = ['la próxima calle', 'la segunda calle', 'la tercera calle', 'la cuarta calle', 'la quinta calle'];
  const lado = g => (g.ang > 0 ? 'derecha' : 'izquierda');
  const orden = g => ({ der: 'gira a la derecha', izq: 'gira a la izquierda', leveder: 'mantente por la derecha', leveizq: 'mantente por la izquierda', u: g.ang < 0 && g.ang > -200 && g.ang !== 180 ? 'toma el retorno a la izquierda' : 'da la vuelta en U', glor: 'vas a entrar a una glorieta. Toma la ' + (ORDS[g.sale] || g.sale) + ' salida' }[g.t]);
  function flecha(g) {
    const s = d => `<svg viewBox="0 0 48 48" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="round" stroke-linejoin="round">${d}</g></svg>`, esp = d => `<g transform="translate(48 0) scale(-1 1)">${d}</g>`;
    const der = '<path d="M14 42V26q0-10 10-10h14M30 7l9 9-9 9"/>', lev = '<path d="M16 42V30q0-5 4-9L34 9M22 8h13v13"/>';
    if (!g) return s('<path d="M24 42V8M13 18L24 7l11 11"/>');
    return ({ der: () => s(der), izq: () => s(esp(der)), leveder: () => s(lev), leveizq: () => s(esp(lev)), u: () => s(esp('<path d="M14 42V18a10 10 0 0 1 20 0v14M25 24l9 9 9-9"/>')), glor: () => s(`<circle cx="24" cy="20" r="9"/><path d="M24 44V30"/><g transform="rotate(${Math.round(g.ang)} 24 20)"><path d="M24 10V3M18 8l6-6 6 6" stroke-width="5"/></g>`), fin: () => s('<path d="M24 44S9 29 9 19a15 15 0 0 1 30 0c0 10-15 25-15 25z"/><circle cx="24" cy="19" r="4"/>') }[g.t] || (() => s('')))();
  }

  let AC = null; // el iPhone exige un toque para dejar sonar
  function despertar() { try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); AC.resume(); } catch { } try { const u = new SpeechSynthesisUtterance('Listo'); u.volume = 0; speechSynthesis.speak(u); } catch { } }
  function campana() { if (!AC || AC.state !== 'running') return false; try { const t = AC.currentTime; [[880, 0], [1175, .11]].forEach(([f, q]) => { const o = AC.createOscillator(), g = AC.createGain(); o.frequency.value = f; g.gain.setValueAtTime(0, t + q); g.gain.linearRampToValueAtTime(.16, t + q + .02); g.gain.exponentialRampToValueAtTime(.001, t + q + .2); o.connect(g).connect(AC.destination); o.start(t + q); o.stop(t + q + .22); }); return true; } catch { return false; } }

  /* ================= pantalla ================= */
  const CSS = `
#guia{position:fixed;inset:0;z-index:50;display:flex;flex-direction:column;background:var(--papel);color:var(--tinta);overflow:hidden}
#guia .g-top{display:grid;grid-template-columns:64px minmax(0,1fr) auto;gap:12px;align-items:center;background:#1747c9;color:#fff;padding:12px 12px 12px 16px;padding-top:max(12px,env(safe-area-inset-top,0px));min-height:98px}
#guia .g-top svg{width:60px;height:60px;display:block}
#guia .g-top b{display:block;font-size:34px;line-height:1;font-weight:800;white-space:nowrap}#guia .g-top b.m{font-size:27px}
#guia .g-top span{display:block;font-size:18px;font-weight:600;line-height:1.2;margin-top:4px}
#guia .g-x{width:48px;height:48px;border-radius:50%;border:2px solid #ffffff90;background:none;color:#fff;font-size:22px;font-weight:800;line-height:1}
#guia .g-mapa{position:relative;flex:1;min-height:0;background:var(--g-suelo);overflow:hidden}
#guia canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
#guia .g-lado{position:absolute;right:10px;top:10px;display:grid;gap:8px}
#guia.para .g-lado [data-g=todo],#guia.para .g-lado [data-g=bolsillo]{display:none}
#guia .g-lado button{min-width:58px;min-height:48px;padding:6px 10px;border:2px solid var(--tinta);border-radius:12px;background:var(--papel);color:var(--tinta);font-weight:800;font-size:15px}
#guia .g-lado button[aria-pressed=true]{background:var(--tinta);color:var(--papel)}
#guia .g-sim{position:absolute;left:10px;bottom:12px;display:flex;align-items:center;gap:0;border:2px solid var(--tinta);border-radius:12px;overflow:hidden;background:var(--papel)}
#guia .g-sim button{min-height:44px;min-width:46px;border:0;background:none;color:var(--tinta);font-weight:800;font-size:15px;padding:4px 10px}
#guia .g-sim button[aria-pressed=true]{background:var(--ya);color:var(--sobreya)}
#guia .g-gps{position:absolute;left:12px;right:80px;bottom:12px;background:var(--papel);border:2px solid var(--ya);border-radius:12px;padding:8px 12px;font-weight:600;font-size:15px}
#guia .g-bajo{border-top:3px solid var(--tinta);padding:12px 16px;padding-bottom:max(14px,env(safe-area-inset-bottom,0px));background:var(--papel);max-height:62%;overflow:auto}
#guia .g-prox{display:grid;grid-template-columns:44px minmax(0,1fr) auto;gap:12px;align-items:center}
#guia .g-prox .bola,#guia .g-llega .bola{width:44px;height:44px;font-size:19px;background:var(--ya);color:var(--sobreya)}
#guia .g-prox b{display:block;font-size:18px;line-height:1.15;font-weight:800}
#guia .g-prox small{display:block;font-size:15px;color:var(--suave);line-height:1.25}
#guia .g-prox .b{min-height:46px;padding:6px 12px;font-size:15px}
#guia .g-llega{display:grid;gap:10px}
#guia .g-llega h2{font-size:23px;line-height:1.1;font-weight:800;margin:0}
#guia .g-barra{height:7px;border-radius:4px;background:var(--linea);margin-top:12px;overflow:hidden}#guia .g-barra i{display:block;height:100%;background:var(--ya)}
#guia .g-desh{margin-top:10px;display:flex;align-items:center;justify-content:space-between;gap:10px;font-size:15px;background:var(--caja);border-radius:10px;padding:4px 4px 4px 12px}#guia .g-desh .b{min-height:44px;padding:4px 12px;font-size:15px}
#guia .g-fila{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px}#guia .g-fila .b{min-height:60px;padding:4px 14px;font-size:15px}#guia .g-fila .paq{grid-template-columns:auto minmax(0,1fr)}
#guia .g-llega .chicos .b{min-height:46px;font-size:15px;padding:4px 8px}#guia .g-llega .chicos.tenue .b{border-color:var(--linea)}
#guia .g-acc{position:sticky;bottom:-14px;display:grid;gap:8px;margin-inline:-16px;padding:8px 16px;background:var(--papel)}
#guia .g-hora{margin-top:8px;min-height:22px;font-size:15px;color:var(--suave);display:flex;justify-content:space-between;gap:12px}#guia .g-hora b{color:var(--tinta);font-weight:800;white-space:nowrap}
#guia .g-negro{position:absolute;inset:0;z-index:5;background:#000;color:#8d8d8d;display:flex;flex-direction:column;justify-content:flex-end;gap:14px;padding:24px 20px max(34px,env(safe-area-inset-bottom,0px));font-size:16px;touch-action:none;user-select:none;-webkit-user-select:none}
#guia .g-negro .g-nt{font-size:28px;font-weight:800;line-height:1.2;color:#cfcfcf;margin-bottom:auto;padding-top:30px}
#guia .g-riel{position:relative;height:68px;border:2px solid #5a5a5a;border-radius:34px;display:grid;place-items:center;font-weight:600;touch-action:none}
#guia .g-riel i{position:absolute;left:4px;top:4px;width:56px;height:56px;border-radius:50%;background:#cfcfcf;color:#000;display:grid;place-items:center;font-style:normal;font-size:34px;font-weight:800;line-height:1;padding-bottom:4px}
@media (orientation:landscape) and (max-height:480px){#guia .g-lado{grid-template-columns:1fr 1fr}#guia{display:grid;grid-template-columns:minmax(0,1fr) 340px;grid-template-rows:auto 1fr}#guia .g-mapa{grid-row:1/3;grid-column:1}#guia .g-top{grid-column:2}#guia .g-bajo{max-height:none;border-top:0;border-left:3px solid var(--tinta)}}`;

  function abrir(op) {
    // op: {red, B (buscador), plan (tiempos), paradas, sim, inicio, est(id), marcar(ids,e,m), motivos, cerrar(), sig() (viaje siguiente), base, titulo,
    //      foto(ids,p,donde,listo), puerta(p,donde,listo), nota(p,listo), alTerminar(), fotos() y mandarFotos(listo)}
    if (!document.getElementById('guia-css')) { const s = document.createElement('style'); s.id = 'guia-css'; s.textContent = CSS; document.head.appendChild(s); }
    const G = document.createElement('div'); G.id = 'guia'; G.setAttribute('role', 'dialog'); G.setAttribute('aria-label', 'Guía de la ruta');
    G.innerHTML = `<div class="g-top"><div class="g-f"></div><div><b class="g-d"></b><span class="g-t"></span></div><button class="g-x" data-g="salir" aria-label="Cerrar la guía">✕</button></div>
<div class="g-mapa"><canvas></canvas>${op.sim ? '<div class="g-sim" role="group" aria-label="Velocidad de la simulación"><button data-g="pausa">Pausa</button><button data-g="vel" data-v="1">1×</button><button data-g="vel" data-v="4">4×</button><button data-g="vel" data-v="10">10×</button><button data-g="salta" aria-label="Saltar a la llegada">Saltar</button></div>' : ''}<div class="g-lado"><button data-g="todo" aria-pressed="false">Ver todo</button><button data-g="voz" aria-pressed="true">Voz</button><button data-g="repite">Repetir</button><button data-g="bolsillo">Bolsillo</button></div><div class="g-gps" hidden></div></div><div class="g-bajo"></div><div class="g-negro" hidden><p class="g-nt"></p><p>Modo bolsillo: la voz sigue y la pantalla no responde a roces.</p><p>Dos toques: repetir la instrucción.</p><div class="g-riel"><i>›</i><span>Desliza para salir</span></div></div>`;
    document.body.appendChild(G); const antes = document.documentElement.style.overflow; document.documentElement.style.overflow = 'hidden';
    const $ = s => G.querySelector(s), cv = $('canvas'), cx = cv.getContext('2d'), red = op.red;
    const P = op.paradas, faltan = p => p.pk.filter(k => !op.est(k.id)), total = P.reduce((t, p) => t + p.pk.length, 0);
    let i = -1, cam = null, fase = 'inicio', pos = null, v = 0, d = 0, dObj = 0, tFix = 0, fuera = 0, vista = null, factor = 1, pausa = false, voz = true, todo = false, dichos = new Set(), viva = true, motivo = false, ultimaAuto = null, tramos = null, wl = null, watch = null, bolsillo = false, alReves = 0, quieto = 0, mudo = 0, salida = 0, recorrido = 0, primero = op.primero, tSale = 0, tPlan = 0, tLlega = 0, sugerida = null, cierre = null, aviso2 = '';
    const cs = getComputedStyle(document.documentElement), col = n => cs.getPropertyValue(n).trim() || '#888';
    let C = {}; const colores = () => C = { suelo: col('--g-suelo'), via: col('--g-via'), borde: col('--g-borde'), casa: col('--g-casa'), num: col('--g-num'), txt: col('--tinta'), ruta: col('--g-ruta'), pas: col('--g-pasado'), ya: col('--ya'), papel: col('--papel'), mz: col('--azultxt') }; colores();

    /* ---- voz ---- */
    const S = window.speechSynthesis; let vz = null; const eligeVoz = () => { try { const l = S.getVoices().filter(x => /^es/i.test(x.lang)); vz = l.find(x => /es[-_](CO|MX|US|419)/i.test(x.lang)) || l[0] || null; } catch { } }; if (S) { eligeVoz(); try { S.addEventListener('voiceschanged', eligeVoz); } catch { } }
    let callado = 0, guardadas = [], ultimaVoz = 0, llegadas = 0, sinSenal = false, avisoRuta = 0;
    let enCola = [];
    function di(t, urgente) { // lo urgente corta lo que esté sonando; lo demás espera su turno
      if (!voz || !S || !t) return; const ah = performance.now(); let espera = enCola.length ? 60 : 0; ultimaVoz = ah;
      try { if (urgente) { enCola.forEach(clearTimeout); enCola = []; espera = 0; if (S.speaking || S.pending) { S.cancel(); espera = 90; } } if (!espera && ah - callado > 5000 && !S.speaking && campana()) espera = 380; } catch { }
      const id = setTimeout(() => { enCola = enCola.filter(x => x !== id); if (!viva) return; try { const u = new SpeechSynthesisUtterance(t); u.lang = vz ? vz.lang : 'es-MX'; if (vz) u.voice = vz; u.rate = 1; u.onend = () => { callado = performance.now(); }; guardadas.push(u); if (guardadas.length > 12) guardadas.shift(); if (S.paused) S.resume(); S.speak(u); } catch { } }, espera); enCola.push(id);
    }
    /* ---- avanzar entre paradas ---- */
    const destino = p => ({ lat: p.lat, lng: p.lng, clat: p.clat, clng: p.clng });
    function siguiente(primera) {
      let j = primero ? P.findIndex(p => p.id === primero && p.lat && faltan(p).length) : -1; primero = null; for (let k = 0; j < 0 && k < P.length; k++) if (P[k].lat && faltan(P[k]).length) j = k;
      if (j < 0) return terminar();
      i = j; motivo = false; calcular(primera ? null : (pos && pos.br)); fase = 'ruta';
      tSale = Date.now(); tPlan = cam ? cam.t : 0; aviso2 = ''; if (op.plan) op.plan.preparar(op.plan.pares(resto(), P[i]), () => viva).then(pintarHora);
      const p = P[i]; di((primera ? 'Empezamos. ' : 'Listo. ') + 'Vamos a la parada ' + p.o + deTantas() + ': ' + hablado(p.nom) + (p.tipo === 'conjunto' && p.dir ? ', en la ' + hablado(p.dir) : '') + '.' + tuNota(p) + ' ' + arranque(primera), true); mudo = performance.now() + 1500; salida = op.sim ? performance.now() + (voz && S && factor === 1 ? 13500 : 900) : 0; pintarBajo();
    }
    const deTantas = () => P.some(x => x.o > P.length) ? '' : ' de ' + P.length;
    const tuNota = p => p.zn ? ' Tu nota: ' + hablado(p.zn).replace(/[.\s]+$/, '') + '.' : '';
    const resto = () => P.filter((p, k) => k !== i && p.lat && faltan(p).length).map(p => ({ p, k: faltan(p).length })); // lo que sigue después de esta parada
    function arranque(primera) { // hacia dónde salir, sin mirar la pantalla
      if (!cam) return 'No encontré camino por calle. Guíate por el mapa.'; if (cam.m < 45) return 'Es aquí mismo, a ' + dicho(cam.m) + '.';
      const a = en(cam, 0), b = en(cam, Math.min(cam.m, 16)), x = rumbo(a.lat, a.lng, b.lat, b.lng), g = pos && pos.br != null ? giro(pos.br, x) : null, w = red.pegar(a.lat, a.lng), calle = w ? red.vias[red.S[w.s].w].n : '';
      const sal = primera || g === null ? (calle ? 'Sal por la ' + calle + '. ' : '') + 'Empieza a andar; si coges para el lado que no es, te aviso.' : Math.abs(g) <= 60 ? 'Arranca derecho, como venías.' : Math.abs(g) >= 120 ? 'Arranca devolviéndote, en contra de como venías.' : 'Arranca hacia tu ' + (g > 0 ? 'derecha' : 'izquierda') + '.';
      const m = dicho(cam.m); return (/^un /.test(m) ? 'Es ' : 'Son ') + m + '. ' + sal + ' ' + proximo(true);
    }
    const cuenta = g => cam.cruces.filter(c => c.l === (g.ang > 0 ? 1 : -1) && c.d > d + 9 && c.d < g.d - 9).length;
    function proximo(inicial) { // la instrucción que sigue, completa
      if (!cam) return ''; const k = cam.giros.findIndex(x => x.d > d + 1); if (k < 0) return 'Ya estás llegando.'; const g = cam.giros[k], m = g.d - d;
      if (g.t === 'fin') return (m > 60 ? 'Sigue derecho ' + dicho(m) + ' y llegas' : 'Ya llegas') + (P[i] ? ' a la parada ' + P[i].o : ' al punto de carga') + (g.lado ? ', ' + g.lado.replace('a la', 'a tu') : '') + '.';
      if (inicial) { if (m < 240) dichos.add('M' + k); if (m < 48) dichos.add('C' + k); if (m < 20) dichos.add('Y' + k); } return (m > 25 ? 'En ' + dicho(m) + ', ' : 'Aquí, ') + completa(g) + '.';
    }
    function completa(g) {
      const por = g.calle ? ', por la ' + g.calle : '';
      if (g.t !== 'der' && g.t !== 'izq') return orden(g) + por;
      const n = cuenta(g), m = g.d - d; return orden(g) + por + (g.final ? ', donde se acaba la calle' : m < 260 && n < 5 ? '. Es ' + VEZ[n] + ' a la ' + lado(g) : '');
    }
    function resumen() { if (fase === 'llegada') return i < 0 ? 'Carga el viaje ' + op.sig() + '.' : 'Estás en la parada ' + P[i].o + ': ' + hablado(P[i].nom) + '. ' + faltan(P[i]).map(k => 'Paquete ' + digitos(k.u) + ', para ' + k.nom).join('. ') + '.' + tuNota(P[i]); if (fase === 'fin') return 'Ruta terminada.'; return cam ? (P[i] ? 'Vas para la parada ' + P[i].o + ', ' + hablado(P[i].nom) + '. ' : '') + proximo() : 'Todavía estoy buscando tu ubicación.'; }
    function ponerBolsillo(si) { bolsillo = si; $('.g-negro').hidden = !si; if (si) { pintarNegro(); di('Modo bolsillo. Guarda el celular y sigue la voz. Para salir, desliza abajo.', true); } }
    function pintarNegro() { if (bolsillo === true) $('.g-nt').textContent = fase === 'llegada' ? 'Llegaste. Desliza para ver qué entregar.' : $('.g-d').textContent + '. ' + $('.g-t').textContent; }
    function vecinas(p) { // entre qué casas queda
      if (!op.B || p.tipo === 'conjunto') return ''; for (const m of op.B.alrededor(p.lat, p.lng, 20)) { const yo = m.l.find(c => op.B.metros(c.lat, c.lng, p.lat, p.lng) < 3); if (!yo) continue; const o = m.l.filter(c => c !== yo && /^\d+$/.test(c.c) && op.B.metros(c.lat, c.lng, p.lat, p.lng) < 14).sort((a, b) => op.B.metros(a.lat, a.lng, p.lat, p.lng) - op.B.metros(b.lat, b.lng, p.lat, p.lng)).slice(0, 2).map(c => +c.c).sort((a, b) => a - b); return o.length === 2 ? ' Queda entre la ' + o[0] + ' y la ' + o[1] + '.' : o.length ? ' Queda al lado de la ' + o[0] + '.' : ''; } return '';
    }
    function calcular(rum) {
      cam = red.trazar(pos, destino(P[i] || op.base), { rumbo: rum == null ? undefined : rum }); d = dObj = 0; fuera = 0; dichos = new Set();
      if (cam && !op.sim) { const q = proyectar(cam, pos.lat, pos.lng, 0, 60); d = dObj = q.d; }
    }
    function llegar() {
      if (fase !== 'ruta') return; fase = 'llegada'; motivo = false; v = 0; recorrido += cam ? cam.m : 0;
      if (i < 0) { di('Llegaste. Ahora empaca el viaje ' + op.sig() + '. Desliza o mira la pantalla para ver la lista.', true); pintarBajo(); return; }
      tLlega = Date.now(); sugerida = null; if (!op.sim && op.plan && tSale) op.plan.llegada((tLlega - tSale) / 1000, tPlan);
      const p = P[i], f = faltan(p), u = cam && cam.giros[cam.giros.length - 1], l = u && u.lado ? u.lado.replace('a la', 'a tu') : ''; llegadas++;
      di('Llegaste a la parada ' + p.o + ': ' + hablado(p.nom) + '. ' + (p.tipo === 'conjunto' ? 'Busca la portería' + (l ? ', ' + l : '') + '.' : (l ? (u.sep > 24 ? 'La calle no llega hasta la puerta: camina unos ' + dicho(u.sep) + ' ' + l + '.' : 'Está ' + l + '.') : '') + vecinas(p)) + ' '
        + (f.length === 1 ? 'Entrega el paquete ' + digitos(f[0].u) + ', para ' + f[0].nom + (f[0].uni ? ', ' + hablado(f[0].uni) : '') : 'Entrega ' + f.length + ' paquetes: ' + f.slice(0, 8).map(k => digitos(k.u) + (f.length <= 4 ? ', para ' + k.nom + (k.uni ? ', ' + hablado(k.uni) : '') : '')).join('. ')) + '.'
        + (p.duda ? ' Ojo: este punto es aproximado, pregunta por la dirección.' : '') + (p.nota ? ' Nota: ' + hablado(p.nota) + '.' : '') + tuNota(p) + (llegadas <= 2 ? ' Cuando termines, toca ' + (op.foto ? 'Tomar foto y seguir.' : 'Entregado, seguir.') : ''), true);
      pintarBajo();
    }
    // al terminar una parada vuelve solo al modo bolsillo, si venía de ahí
    function cerrarParada(e, m, auto) { if (bolsillo === 'vuelve') { bolsillo = true; $('.g-negro').hidden = false; } const p = P[i], ids = faltan(p).map(k => k.id);
      if (!op.sim && !auto) {
        if (op.plan && tLlega) op.plan.entrega(p, p.pk.length, (Date.now() - tLlega) / 1000);
        const m2 = pos && pos.ac <= 15 && v < 2 ? metros(pos.la, pos.lo, p.lat, p.lng) : 0; // entregó lejos del punto del mapa: puede que el punto esté mal
        sugerida = e === 'ok' && op.puerta && !p.pta && m2 > (p.tipo === 'conjunto' ? 60 : 30) && m2 < 400 ? { p, m: m2, donde: { lat: pos.la, lng: pos.lo, ac: pos.ac } } : null;
      }
      op.marcar(ids, e, m); ultimaAuto = auto ? { ids, p } : null; siguiente(false); }
    function conFoto(id) { // se abre la cámara; al volver con la foto queda entregado y sigue
      const p = P[i], ids = id ? [id] : faltan(p).map(k => k.id), aqui = i;
      op.foto(ids, p, pos && !op.sim ? { lat: pos.la, lng: pos.lo, ac: pos.ac } : null, ok => {
        despierta(); if (!ok || !viva || i !== aqui || fase !== 'llegada') return;
        if (faltan(p).some(k => !ids.includes(k.id))) { op.marcar(ids, 'ok', ''); pintarBajo(); } else cerrarParada('ok', '');
      });
    }
    function terminar() {
      fase = 'fin'; cam = null; const l = P.flatMap(p => p.pk), q = e => l.filter(k => op.est(k.id)?.e === e); cierre = { ok: q('ok').length, no: q('no').length, conf: q('conf') };
      cierre.r = (op.alTerminar && op.alTerminar()) || {}; const n = cierre.r.vuelta;
      di('Terminaste la ruta.' + (n ? (n === 1 ? ' Un paquete pasa' : ' ' + n + ' paquetes pasan') + ' a la segunda vuelta.' : ''), true); pintarBajo();
    }

    /* ---- panel de abajo ---- */
    function pintarBajo() {
      G.classList.toggle('para', fase === 'llegada' || fase === 'fin');
      const c = $('.g-bajo'), hechos = P.reduce((t, p) => t + p.pk.length - faltan(p).length, 0), barra = `<div class="g-barra" role="img" aria-label="${hechos} de ${total} paquetes"><i style="width:${100 * hechos / total}%"></i></div>`, sg = op.sig();
      if (fase === 'fin') {
        const { ok, no, conf, r } = cierre, nf = op.fotos ? op.fotos() : 0;
        c.innerHTML = `<div class="g-llega"><h2>Ruta terminada</h2><p>${ok} de ${total} entregados${no ? ', ' + no + ' sin entregar' : ''}. Recorriste ${larga(recorrido)}.</p>${corregir()}${r.vuelta ? `<p class="nota">${r.vuelta === 1 ? '1 paquete pasa' : r.vuelta + ' paquetes pasan'} a la segunda vuelta${r.viaje ? ', que es el viaje ' + esc(r.viaje) : ''}.</p>` : ''}${r.revisar ? `<p class="nota">${r.revisar === 1 ? '1 paquete queda' : r.revisar + ' paquetes quedan'} en direcciones por revisar.</p>` : ''}${conf.length ? `<p class="nota">Avanzaste sin confirmar ${conf.length === 1 ? 'un paquete' : conf.length + ' paquetes'}: ${conf.map(k => esc(k.u)).join(', ')}.</p><button class="b y g" data-g="conf">Sí, ${conf.length === 1 ? 'lo entregué' : 'los entregué todos'}</button>` : ''}${nf ? `<button class="b ${conf.length ? '' : 'y'} g" data-g="fotos">Guardar ${nf === 1 ? 'la foto' : 'las ' + nf + ' fotos'}</button>` : ''}${sg && op.base ? `<button class="b p g" data-g="base">Volver a cargar el viaje ${esc(sg)}</button>` : ''}<button class="b" data-g="salir">Cerrar</button></div>`; return;
      }
      if (fase === 'inicio') { c.innerHTML = '<p><b>Buscando tu ubicación…</b></p><p>Si el iPhone pregunta, toca «Permitir».</p>'; return; }
      if (i < 0) { c.innerHTML = fase === 'llegada' ? `<div class="g-llega"><h2>Carga el viaje ${esc(sg)}</h2><button class="b y g" data-g="otro">Ver qué empacar</button></div>` : `<div class="g-prox"><span class="bola">↺</span><span><b>Vuelves a cargar</b><small>Viaje ${esc(sg)}</small></span><button class="b" data-g="llegue">Ya llegué</button></div>`; return; }
      const p = P[i], f = faltan(p);
      if (fase === 'llegada') {
        const una = f.length === 1, cuerpo = k => `<div class="paq"><span class="num">${esc(k.u || '????')}</span><span><span>${esc(k.nom)}</span>${k.uni ? `<em>${esc(k.uni)}</em>` : ''}${k.cob ? `<em> Cobrar ${esc(k.cob)}</em>` : ''}</span></div>`;
        c.innerHTML = `<div class="g-llega"><div class="g-prox"><span class="bola">${p.o}</span><span><b>${esc(p.nom)}</b><small>${esc(p.dir || p.bar || '')}</small></span><span></span></div>${aviso2 ? `<p class="nota" role="status">${esc(aviso2)}</p>` : ''}${p.duda ? `<p class="nota"><b>Punto aproximado.</b> ${esc(p.duda)}</p>` : ''}${p.nota ? `<p class="nota">${esc(p.nota)}</p>` : ''}${p.zn ? `<p class="nota"><b>Tu nota:</b> ${esc(p.zn)}</p>` : ''}${motivo
          ? `<p><b>¿Qué pasó${una ? '' : ' con ' + (f.length === p.pk.length ? 'los ' + f.length : 'los que faltan')}?</b></p><div class="motivos">${op.motivos.map((m, j) => `<button class="b" data-g="motivo" data-v="${j}">${esc(m)}</button>`).join('')}<button class="b" data-g="nomot">Volver</button></div>`
          : `<div class="lista-paq">${f.map(k => `<div class="g-fila">${cuerpo(k)}${una || !op.foto ? '' : `<button class="b" data-g="foto" data-id="${esc(k.id)}" aria-label="Foto solo del ${esc(k.u)}">Foto</button>`}</div>`).join('')}</div>
<div class="g-acc"><button class="b y g" data-g="${op.foto ? 'foto' : 'ok'}">${op.foto ? (una ? 'Tomar foto y seguir' : 'Una foto para los ' + f.length + ' y seguir') : una ? 'Entregado, seguir' : 'Entregué los ' + f.length + ', seguir'}</button>
<div class="${op.foto ? 'dos' : 'tramos'} chicos" style="margin:0">${op.foto ? `<button class="b" data-g="ok">${una ? 'Entregado' : 'Entregados'} sin foto</button>` : ''}<button class="b" data-g="no">No se pudo${op.foto ? '' : ' entregar'}</button></div></div>
${op.puerta ? `<div class="dos chicos tenue"><button class="b" data-g="puerta">La puerta es aquí</button><button class="b" data-g="nota">${p.zn ? 'Cambiar nota' : 'Agregar nota'}</button></div>` : ''}`}</div>`; return;
      }
      c.innerHTML = `<div class="g-prox"><span class="bola">${p.o}</span><span><b>${esc(p.nom)}</b><small>${f.length === 1 ? '<span class="num">' + esc(f[0].u || '????') + '</span> ' + esc(f[0].nom) : f.length + ' paquetes: <span class="num">' + f.slice(0, 5).map(k => esc(k.u || '????')).join(' ') + (f.length > 5 ? '…' : '') + '</span>'}</small></span><button class="b" data-g="llegue">Ya llegué</button></div>${barra}${op.plan ? '<p class="g-hora"></p>' : ''}${corregir()}${ultimaAuto ? `<div class="g-desh"><span>Seguí solo. Parada ${ultimaAuto.p.o} queda por confirmar.</span><button class="b" data-g="desh">Volver a ella</button></div>` : ''}`; pintarHora();
    }
    const corregir = () => sugerida ? `<div class="g-desh"><span>Entregaste a ${larga(sugerida.m)} del punto del mapa en ${esc(sugerida.p.nom)}.</span><button class="b" data-g="corrige">Corregirlo</button></div>` : '';
    function pintarHora() { // a qué hora llega a esta parada y a qué hora termina el viaje
      const x = $('.g-hora'); if (!x || !cam || i < 0 || fase !== 'ruta' || !op.plan.tiene(op.plan.pares(resto(), P[i]))) return; const t = Date.now() + cam.t * (1 - Math.min(1, d / cam.m)) * op.plan.via() * 1000, p = P[i], fin = op.plan.horas(resto(), p, t + op.plan.atender(p, faltan(p).length) * 1000).fin;
      const h = `<span>Llegas <b>${esc(op.plan.hora(t))}</b></span><span>Terminas <b>${esc(op.plan.hora(fin, 5))}</b></span>`; if (x.dataset.h !== h) { x.innerHTML = h; x.dataset.h = h; }
    }
    function pintarArriba() {
      const f = $('.g-f'), a = $('.g-d'), b = $('.g-t'); let fl, da, tx;
      if (fase === 'ruta' && cam) { const g = cam.giros.find(x => x.d > d + 1) || cam.giros[cam.giros.length - 1], m = Math.max(0, g.d - d); fl = flecha(m > 700 && g.t !== 'fin' ? null : g); da = larga(m); tx = (m > 700 && g.t !== 'fin' ? 'Sigue derecho' : frase(g)) + (g.t === 'fin' && g.lado ? ', queda ' + g.lado : g.calle && m <= 700 ? ' por ' + g.calle : ''); if (i < 0 && g.t === 'fin') tx = 'Llegas al punto de carga'; }
      else if (fase === 'llegada') { fl = flecha({ t: 'fin' }); da = i < 0 ? 'Llegaste' : 'Parada ' + P[i].o + deTantas(); tx = i < 0 ? '' : P[i].nom; }
      else if (fase === 'fin') { fl = flecha({ t: 'fin' }); da = 'Listo'; tx = op.titulo || ''; } else { fl = flecha(); da = 'Un momento'; tx = 'Ubicándote en el mapa'; }
      if (f.dataset.k !== fl) { f.innerHTML = fl; f.dataset.k = fl; } if (a.textContent !== da) { a.textContent = da; a.className = 'g-d' + (fase === 'ruta' ? '' : ' m'); } if (b.textContent !== tx) b.textContent = tx; pintarNegro();
    }
    function avisos() { // voz por etapas: lejos, medio, cerca, aquí, y confirmación después del giro
      if (fase !== 'ruta' || !cam || performance.now() < mudo || (op.sim && factor > 4)) return; const gs = cam.giros; let k = gs.findIndex(x => x.d > d + 1); if (k < 0) return; if (cam.k > k) k = cam.k; else cam.k = k;
      const g = gs[k], m = Math.max(0, g.d - d), an = k ? gs[k - 1] : null, desde = an ? an.df || an.d : 0, ve = op.sim ? 6.7 * factor : Math.max(4.5, v), una = c => dichos.has(c) ? false : (dichos.add(c), true);
      const ya = Math.max(15, ve * 2), cerca = Math.max(48, ve * 7), medio = Math.max(150, ve * 17), lejos = Math.max(430, ve * 36);
      if (an && an.t === 'glor' && d < desde) { an.salidas.forEach((q, j) => { if (d > q - Math.max(12, ve * 1.8) && una('S' + k + '.' + j)) di(j < an.salidas.length - 1 ? 'Esta no.' : 'Sal aquí, a la derecha.', true); }); return; }
      if (an && d - desde > 14 && d - desde < 70 && una('F' + k)) { if (m > medio + 60) { di(ANIMO[k % 3] + ' Sigue derecho ' + dicho(m) + (an.calle ? ' por la ' + an.calle : '') + '.'); return; } if (m > cerca + 40 && una('M' + k)) { di('Ahora, ' + (g.t === 'fin' ? proximo().replace(/^S/, 's') : 'en ' + dicho(m) + ', ' + completa(g) + '.')); return; } }
      if (g.t === 'fin') {
        if (m < medio && m > cerca + 25 && una('M' + k)) di(P[i] ? 'En ' + dicho(m) + ' llegas a la parada ' + P[i].o + (g.lado ? ', ' + g.lado.replace('a la', 'a tu') : '') + '.' : 'En ' + dicho(m) + ' llegas al punto de carga.');
        else if (m < cerca && m > 24 && una('C' + k)) di('Ve bajando la velocidad. ' + (P[i] ? (P[i].tipo === 'conjunto' ? 'La portería' : 'La casa' + (P[i].casa ? ' ' + P[i].casa : '')) : 'El punto de carga') + ' queda ' + (g.lado ? g.lado.replace('a la', 'a tu') + ', ' : '') + 'en ' + dicho(m) + '.', true);
      } else if (m <= ya) { if (una('Y' + k)) { const q = gs[k + 1], junto = q && q.t !== 'fin' && q.d - (g.df || g.d) < 65, pega = junto ? ', y enseguida ' + orden(q) : ''; dichos.add('C' + k); if (junto) ['F', 'M', ...(q.d - (g.df || g.d) < 55 ? ['C'] : [])].forEach(c => dichos.add(c + (k + 1))); di((g.t === 'glor' ? 'Entra a la glorieta. Es la ' + (ORDS[g.sale] || g.sale) + ' salida' : g.t === 'der' || g.t === 'izq' ? 'Gira aquí a la ' + lado(g) : g.t === 'u' ? 'Aquí, ' + orden(g) : 'Aquí, por la ' + lado(g)) + pega + '.', true); } }
      else if (m < cerca) { if (una('C' + k)) { dichos.add('M' + k); const n = g.t === 'der' || g.t === 'izq' ? cuenta(g) : 0; di(g.t === 'glor' ? 'Ya llegas a la glorieta.' : g.t === 'der' || g.t === 'izq' ? 'Prepárate para girar a la ' + lado(g) + (g.final ? ', donde se acaba la calle' : n === 0 ? ', en la próxima calle' : n === 1 ? '. No es esta calle, es la siguiente' : '') + '.' : 'Prepárate: ' + orden(g) + '.', true); } }
      else if (m < medio) { if (una('M' + k)) di('En ' + dicho(m) + ', ' + completa(g) + '.'); }
      else if (m < lejos && m > medio + 90 && g.d - desde > lejos * 1.35) { if (una('L' + k)) di('En ' + dicho(m) + ', ' + orden(g) + (g.calle ? ' por la ' + g.calle : '') + '.'); }
      if (m > medio + 200 && performance.now() - ultimaVoz > 50000 / (op.sim ? factor : 1)) { const q = dicho(m); di('Vas bien, sigue derecho. ' + (/^un /.test(q) ? 'Falta ' : 'Faltan ') + q + (g.t === 'fin' ? ' para llegar.' : ' para el próximo giro.')); }
    }

    /* ---- GPS ---- */
    const aviso = t => { const a = $('.g-gps'); a.hidden = !t; a.textContent = t || ''; };
    function fijo(q) {
      const { latitude: la, longitude: lo, accuracy: ac, heading: h, speed: sp } = q.coords, ah = performance.now();
      if (ac > 120 && fase !== 'inicio') { aviso('Señal GPS débil. Sal a un lugar abierto.'); return; } aviso(''); ultFijo = ah; if (sinSenal) { sinSenal = false; if (fase === 'ruta') setTimeout(() => di('Volvió la señal. ' + proximo(), true), 1200); }
      const ant = pos; v = sp != null && sp >= 0 ? sp : ant && ant.t ? Math.min(28, metros(ant.la, ant.lo, la, lo) / Math.max(.5, (ah - ant.t) / 1000)) : 0;
      const br = h != null && !isNaN(h) && v > 1.2 ? h : ant && metros(ant.la, ant.lo, la, lo) > 6 ? rumbo(ant.la, ant.lo, la, lo) : ant ? ant.br : null;
      pos = { lat: la, lng: lo, la, lo, br, t: ah, ac };
      if (fase === 'inicio') { siguiente(true); return; }
      if (fase === 'llegada' && i >= 0) { const p = P[i]; if (metros(la, lo, p.lat, p.lng) > 75 + ac && v > 2.5) cerrarParada('conf', 'Siguió sin confirmar', true); return; }
      if (fase !== 'ruta' || !cam) return;
      const r = proyectar(cam, la, lo, d - 40, d + 260), lim = Math.max(28, Math.min(60, ac * 1.3));
      if (r.off > lim) { if (++fuera >= 3) { const t = proyectar(cam, la, lo, 0, cam.m); if (t.off < 20 && t.d > d) { dObj = d = t.d; fuera = 0; } else recalcular(br, 'Te saliste de la ruta. Ya la corregí. '); } else dObj = d; } else { fuera = 0; dObj = r.d; const q = en(cam, r.d), z = en(cam, Math.min(cam.m, r.d + 12)); if (h != null && !isNaN(h) && v > 2.2 && cam.m - r.d > 40 && Math.abs(giro(h, rumbo(q.lat, q.lng, z.lat, z.lng))) > 135) { if (++alReves >= 3) { alReves = 0; recalcular(br, 'Vas en sentido contrario. '); } } else alReves = 0; }
      tFix = ah; const dest = i < 0 ? op.base : P[i];
      if (!cam) return; const recta = metros(la, lo, dest.lat, dest.lng), resta = cam.m - dObj, sg = cam.giros.find(x => x.d > dObj + 1);
      quieto = v < 1 ? quieto || ah : 0;
      if ((resta < 15 && r.off < lim) || (sg && sg.t === 'fin' && recta < 20 && resta < 40) || (quieto && ah - quieto > 5000 && recta < 35)) llegar();
    }
    function recalcular(br, t) { calcular(br); if (!cam) return; const ah = performance.now(); if (ah - avisoRuta > 7000) { avisoRuta = ah; di(t + proximo(true), true); } }
    let ultFijo = 0; const vigila = op.sim ? 0 : setInterval(() => { if (!ultFijo || fase !== 'ruta') return; if (performance.now() - ultFijo > 14000 && !sinSenal) { sinSenal = true; aviso('Sin señal GPS. Sigue por la misma calle.'); di('Perdí la señal del GPS. Sigue derecho mientras vuelve.', true); } }, 3000);
    if (op.sim) { pos = { lat: op.inicio.lat, lng: op.inicio.lng, br: null }; }
    else if (navigator.geolocation) { const err = e => aviso(e.code === 1 ? 'Safari no tiene permiso de ubicación. Actívalo en Ajustes, Privacidad, Localización, Safari.' : 'Buscando señal GPS…'); watch = navigator.geolocation.watchPosition(fijo, err, { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 }); }
    else aviso('Este navegador no da la ubicación.');
    const relojHora = op.plan ? setInterval(pintarHora, 5000) : 0;
    const despierta = async () => { try { if (viva && document.visibilityState === 'visible') wl = await navigator.wakeLock.request('screen'); } catch { if (!op.sim && viva) aviso('Para que la pantalla no se apague: quita el modo de bajo consumo y pon Bloqueo automático en Nunca.'); } }; despierta(); document.addEventListener('visibilitychange', despierta);

    /* ---- mapa ---- */
    const anclas = []; red.vias.forEach(w => { if (!w.n) return; let L = 0, sig = 40; for (let k = 1; k < w.p.length; k++) { const a = w.p[k - 1], b = w.p[k], m = metros(red.LA[a], red.LO[a], red.LA[b], red.LO[b]); if (L + m / 2 >= sig && m > 14) { anclas.push({ n: w.n, t: w.t, la: (red.LA[a] + red.LA[b]) / 2, lo: (red.LO[a] + red.LO[b]) / 2, br: rumbo(red.LA[a], red.LO[a], red.LA[b], red.LO[b]) }); sig = L + m + 140; } L += m; } });
    const cajas = red.vias.map(w => { let y0 = 90, y1 = -90, x0 = 180, x1 = -180; for (const k of w.p) { y0 = Math.min(y0, red.LA[k]); y1 = Math.max(y1, red.LA[k]); x0 = Math.min(x0, red.LO[k]); x1 = Math.max(x1, red.LO[k]); } return [y0, y1, x0, x1]; });
    let cerca = { la: 0, lo: 0, r: 0, v: [], m: [], a: [] };
    function alrededor(la, lo, r) { if (metros(cerca.la, cerca.lo, la, lo) < 60 && cerca.r >= r) return cerca; const q = r + 90, dy = q / ML, dx = q / MG; cerca = { la, lo, r, v: red.vias.filter((w, k) => cajas[k][0] < la + dy && cajas[k][1] > la - dy && cajas[k][2] < lo + dx && cajas[k][3] > lo - dx).sort((a, b) => b.t - a.t), m: op.B && r < 420 ? op.B.alrededor(la, lo, q) : [], a: anclas.filter(z => Math.abs(z.la - la) < dy && Math.abs(z.lo - lo) < dx) }; return cerca; }
    const ANCHO = [13, 10, 7.5, 4.5];
    function dibujar() {
      const W = cv.clientWidth, H = cv.clientHeight, dp = Math.min(2, window.devicePixelRatio || 1); if (!W || !H) return; if (cv.width !== Math.round(W * dp) || cv.height !== Math.round(H * dp)) { cv.width = Math.round(W * dp); cv.height = Math.round(H * dp); }
      const c = vista; cx.setTransform(1, 0, 0, 1, 0, 0); cx.fillStyle = C.suelo; cx.fillRect(0, 0, cv.width, cv.height); if (!c) return;
      const z = c.z * dp, th = c.br * R, co = Math.cos(th), si = Math.sin(th), ox = W / 2 * dp, oy = (todo ? .5 : .68) * H * dp, rad = Math.hypot(W, H) * .62 / c.z;
      const X = lo => (lo - c.lng) * MG, Y = la => -(la - c.lat) * ML, T = (la, lo) => { const x = X(lo), y = Y(la); return [(x * co + y * si) * z + ox, (-x * si + y * co) * z + oy]; };
      const q = alrededor(c.lat, c.lng, rad), mundo = () => cx.setTransform(z * co, -z * si, z * si, z * co, ox, oy), plano = () => cx.setTransform(1, 0, 0, 1, 0, 0);
      mundo(); cx.lineCap = cx.lineJoin = 'round'; const min = 1.6 / c.z;
      const traza = w => { cx.beginPath(); w.p.forEach((k, j) => j ? cx.lineTo(X(red.LO[k]), Y(red.LA[k])) : cx.moveTo(X(red.LO[k]), Y(red.LA[k]))); };
      if (c.z > .8) { cx.fillStyle = C.casa; for (const m of q.m) for (const k of m.l) cx.fillRect(X(k.lng) - 2.6, Y(k.lat) - 2.6, 5.2, 5.2); }
      cx.strokeStyle = C.borde; for (const w of q.v) { cx.lineWidth = Math.max(min, ANCHO[w.t]) + 2.2; traza(w); cx.stroke(); }
      cx.strokeStyle = C.via; for (const w of q.v) { cx.lineWidth = Math.max(min, ANCHO[w.t]); traza(w); cx.stroke(); }
      const linea = (k, a, b, color, an) => { if (b <= a) return; cx.beginPath(); const p = en(k, a), f = en(k, b); cx.moveTo(X(p.lng), Y(p.lat)); for (let j = p.i; j < f.i; j++) cx.lineTo(X(k.pts[j][1]), Y(k.pts[j][0])); cx.lineTo(X(f.lng), Y(f.lat)); cx.lineWidth = an / c.z; cx.strokeStyle = color; cx.stroke(); };
      if (todo && tramos) for (const k of tramos) if (k) linea(k, 0, k.m, C.ruta, 5);
      if (cam && !todo) { linea(cam, 0, d, C.pas, 7); linea(cam, d, cam.m, C.papel, 12); linea(cam, d, cam.m, C.ruta, 8); }
      plano(); cx.textAlign = 'center'; cx.textBaseline = 'middle'; const F = 'Overpass,"Helvetica Neue",Arial,sans-serif', puestos = [];
      const cabe = (x, y, w, h) => { if (x - w < 0 || x + w > cv.width || y - h < 0 || y + h > cv.height) return false; for (const p of puestos) if (Math.abs(p[0] - x) < p[2] + w && Math.abs(p[1] - y) < p[3] + h) return false; puestos.push([x, y, w, h]); return true; };
      if (pos) { const m = T(pos.lat, pos.lng); puestos.push([m[0], m[1], 26 * dp, 26 * dp]); }
      if (c.z > 2.3) { cx.font = `400 ${9.5 * dp}px ${F}`; cx.fillStyle = C.num; for (const m of q.m) for (const k of m.l) { const [x, y] = T(k.lat, k.lng); if (x > 0 && y > 0 && x < cv.width && y < cv.height && k.c) cx.fillText(k.c.replace('*', ''), x, y); } }
      const dibP = (p, act) => { if (!p.lat) return; const [x, y] = T(p.lat, p.lng); if (x < -40 || y < -40 || x > cv.width + 40 || y > cv.height + 40) return; const r = (act ? 17 : 13) * dp, ok = !faltan(p).length; cx.beginPath(); cx.arc(x, y, r, 0, 7); cx.fillStyle = act ? C.ya : ok ? C.pas : C.txt; cx.fill(); cx.lineWidth = 2.5 * dp; cx.strokeStyle = C.papel; cx.stroke(); cx.fillStyle = act ? '#1b0b04' : C.papel; cx.font = `800 ${(act ? 17 : 14) * dp}px ${F}`; cx.fillText(ok ? '✓' : p.o, x, y + dp); puestos.push([x, y, r, r]); };
      P.forEach((p, k) => k !== i && dibP(p, false)); if (i >= 0 && fase !== 'fin') dibP(P[i], true);
      const rot = (t, x, y, g, f, color, gr) => { cx.save(); cx.translate(x, y); cx.rotate(g); cx.font = f; cx.lineWidth = gr; cx.strokeStyle = C.suelo; cx.lineJoin = 'round'; cx.strokeText(t, 0, 0); cx.fillStyle = color; cx.fillText(t, 0, 0); cx.restore(); };
      if (c.z > .55) for (const a of q.a) { if (a.t > 2 && c.z < 1.2) continue; const [x, y] = T(a.la, a.lo); let g = a.br - 90 - c.br; g = ((g + 540) % 360) - 180; if (g > 90) g -= 180; if (g < -90) g += 180; const w = a.n.length * 3.4 * dp + 8; if (cabe(x, y, Math.abs(Math.cos(g * R)) * w + 9 * dp, Math.abs(Math.sin(g * R)) * w + 9 * dp)) rot(a.n, x, y, g * R, `600 ${13 * dp}px ${F}`, C.txt, 4 * dp); }
      if (c.z > 1.05) for (const m of q.m) { if (m.l.length < 4) continue; const [x, y] = T(m.lat, m.lng); if (cabe(x, y, 24 * dp, 10 * dp)) rot('Mz ' + m.mz, x, y, 0, `800 ${14 * dp}px ${F}`, C.mz, 4 * dp); }
      if (pos) { const [x, y] = T(pos.lat, pos.lng), g = ((pos.br || 0) - c.br) * R; cx.save(); cx.translate(x, y); cx.rotate(g); const s = dp * (todo ? .8 : 1.15); cx.beginPath(); cx.moveTo(0, -19 * s); cx.lineTo(14 * s, 15 * s); cx.lineTo(0, 8 * s); cx.lineTo(-14 * s, 15 * s); cx.closePath(); cx.lineJoin = 'round'; cx.lineWidth = 6 * s; cx.strokeStyle = C.papel; cx.stroke(); cx.fillStyle = C.ya; cx.fill(); cx.lineWidth = 2 * s; cx.strokeStyle = C.txt; cx.stroke(); cx.restore(); }
    }
    function encuadre() { const l = P.filter(p => p.lat).map(p => [p.lat, p.lng]); if (pos) l.push([pos.lat, pos.lng]); const y0 = Math.min(...l.map(p => p[0])), y1 = Math.max(...l.map(p => p[0])), x0 = Math.min(...l.map(p => p[1])), x1 = Math.max(...l.map(p => p[1])); return { lat: (y0 + y1) / 2, lng: (x0 + x1) / 2, br: 0, z: Math.min((cv.clientWidth - 90) / Math.max(200, (x1 - x0) * MG), (cv.clientHeight - 190) / Math.max(200, (y1 - y0) * ML)) }; }

    /* ---- reloj ---- */
    let t0 = performance.now();
    function paso(t) {
      if (!viva) return; const dt = Math.min(.1, (t - t0) / 1000); t0 = t;
      if (cam && fase === 'ruta') {
        if (op.sim) { if (!pausa && t > salida) { const g = cam.giros.find(x => x.d > d) || {}, freno = Math.min(1, .45 + Math.max(0, (g.d ?? 1e9) - d) / 60); d = Math.min(cam.m, d + 24 / 3.6 * factor * freno * dt); } }
        else { const pr = dObj + v * Math.min(2.2, (t - tFix) / 1000); d += (Math.min(cam.m, pr) - d) * (1 - Math.exp(-dt * 3.5)); }
        if (op.sim || fuera === 0) { const p = en(cam, d), q = en(cam, Math.min(cam.m, d + 7)), a = en(cam, Math.max(0, d - 3)); const br = metros(a.lat, a.lng, q.lat, q.lng) > 1 ? rumbo(a.lat, a.lng, q.lat, q.lng) : pos.br || 0; pos = { ...pos, lat: p.lat, lng: p.lng, br: pos.br == null ? br : (pos.br + giro(pos.br, br) * (1 - Math.exp(-dt * (op.sim ? 4 + factor : 5))) + 360) % 360 }; }
        avisos(); if (op.sim && cam.m - d < 1) llegar();
      }
      let meta; if (todo) meta = encuadre(); else if (pos) { const g = cam && fase === 'ruta' ? cam.giros.find(x => x.d > d) : null, m = g ? g.d - d : 0; meta = { lat: pos.lat, lng: pos.lng, br: pos.br || 0, z: fase === 'llegada' ? 3.1 : g && g.t === 'fin' && m < 80 ? 2.7 : m < 130 ? 2.1 : 1.45 }; }
      if (meta) { if (!vista) vista = { ...meta }; else { const k = 1 - Math.exp(-dt * (op.sim && factor > 4 ? 9 : 4.5)); vista = { lat: vista.lat + (meta.lat - vista.lat) * k, lng: vista.lng + (meta.lng - vista.lng) * k, br: (vista.br + giro(vista.br, meta.br) * k * .8 + 360) % 360, z: vista.z * Math.pow(meta.z / vista.z, k * .7) }; } }
      pintarArriba(); dibujar(); requestAnimationFrame(paso);
    }
    function cerrar() { viva = false; clearInterval(vigila); clearInterval(relojHora); try { S && S.cancel(); } catch { } if (watch != null) navigator.geolocation.clearWatch(watch); try { wl && wl.release(); } catch { } document.removeEventListener('visibilitychange', despierta); document.documentElement.style.overflow = antes; G.remove(); op.cerrar && op.cerrar(); }
    G.addEventListener('pointerdown', () => { try { if (AC && AC.state !== 'running') AC.resume(); } catch { } }); // al volver de la cámara el sonido queda en pausa
    const vels = () => G.querySelectorAll('[data-g=vel]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.v === factor));
    G.addEventListener('click', ev => {
      const b = ev.target.closest('[data-g]'); if (!b) return; const { g, v: val } = b.dataset;
      if (g === 'salir') cerrar();
      else if (g === 'llegue') { if (cam) { d = cam.m; if (op.sim) { const z = en(cam, cam.m); pos = { ...pos, lat: z.lat, lng: z.lng }; } } llegar(); }
      else if (g === 'foto') conFoto(b.dataset.id);
      else if (g === 'ok') cerrarParada('ok', '');
      else if (g === 'puerta') { const p = P[i]; op.puerta(p, pos && !op.sim ? { lat: pos.la, lng: pos.lo, ac: pos.ac } : null, t => { aviso2 = t; if (fase === 'llegada') { pintarBajo(); $('.g-bajo').scrollTop = 0; } }); }
      else if (g === 'nota') op.nota(P[i], () => { if (fase === 'llegada') pintarBajo(); });
      else if (g === 'corrige') { const q = sugerida; sugerida = null; op.puerta(q.p, q.donde, () => {}); pintarBajo(); }
      else if (g === 'fotos') op.mandarFotos(() => { if (fase === 'fin') pintarBajo(); });
      else if (g === 'no') { motivo = true; pintarBajo(); }
      else if (g === 'nomot') { motivo = false; pintarBajo(); }
      else if (g === 'motivo') cerrarParada('no', op.motivos[+val]);
      else if (g === 'conf') { op.marcar(cierre.conf.map(k => k.id), 'ok', ''); cierre.ok += cierre.conf.length; cierre.conf = []; pintarBajo(); }
      else if (g === 'desh') { op.marcar(ultimaAuto.ids, null); ultimaAuto = null; siguiente(false); }
      else if (g === 'voz') { voz = !voz; b.setAttribute('aria-pressed', voz); if (!voz) try { S.cancel(); } catch { } }
      else if (g === 'todo') { todo = !todo; b.setAttribute('aria-pressed', todo); b.textContent = todo ? 'Seguir' : 'Ver todo'; if (todo) { tramos = []; let a = pos; for (const p of P) if (p.lat && faltan(p).length) { tramos.push(red.trazar(a, p)); a = p; } } cerca.r = 0; }
      else if (g === 'repite') di(resumen(), true);
      else if (g === 'bolsillo') ponerBolsillo(true);
      else if (g === 'pausa') { pausa = !pausa; b.textContent = pausa ? 'Seguir' : 'Pausa'; b.setAttribute('aria-pressed', pausa); }
      else if (g === 'vel') { factor = +val; if (factor > 1) salida = 0; vels(); }
      else if (g === 'salta') { if (cam && fase === 'ruta') { salida = 0; const x = cam.giros.find(y => y.d > d + 1), m = x ? x.d - d : 0, a = m > 190 ? x.d - 175 : x && x.t !== 'fin' ? (x.df || x.d) + 13 : cam.m - 20; dichos.add('F' + cam.giros.indexOf(x)); d = Math.min(cam.m, Math.max(d, a)); vista = null; if (pausa) G.querySelector('[data-g=pausa]').click(); } }
      else if (g === 'base') { i = -1; P.length && (fase = 'ruta'); calcular(pos.br); if (!cam) { fase = 'fin'; } pintarBajo(); }
      else if (g === 'otro') { cerrar(); op.otro && op.otro(); }
    });
    const negro = $('.g-negro'), riel = $('.g-riel'), perilla = $('.g-riel i'); let x0 = null, toque = 0;
    negro.addEventListener('pointerdown', e => { if (e.target.closest('.g-riel i')) { x0 = e.clientX; try { perilla.setPointerCapture(e.pointerId); } catch { } } else { const ah = performance.now(); if (ah - toque < 450) { di(resumen(), true); toque = 0; } else toque = ah; } });
    negro.addEventListener('pointermove', e => { if (x0 === null) return; const L = riel.clientWidth - 64, q = Math.max(0, Math.min(L, e.clientX - x0)); perilla.style.transform = `translateX(${q}px)`; if (q > L * .82) { x0 = null; perilla.style.transform = ''; $('.g-negro').hidden = true; bolsillo = fase === 'llegada' ? 'vuelve' : false; } });
    const suelta = () => { x0 = null; perilla.style.transform = ''; }; negro.addEventListener('pointerup', suelta); negro.addEventListener('pointercancel', suelta);
    vels(); pintarBajo(); pintarArriba(); if (op.sim) siguiente(true); requestAnimationFrame(t => { t0 = t; paso(t); });
    const avisa = t => { aviso(t); di(t, true); setTimeout(() => { if (viva && $('.g-gps').textContent === t) aviso(''); }, 12000); };
    return raiz.Guia.actual = { cerrar, avisa, refresca: () => { if (fase === 'fin') pintarBajo(); }, estado: () => ({ fase, i, d, m: cam && cam.m, pos, fuera, camino: cam }) };
  }
  raiz.Guia = { despertar, campana, crearRed, abrir, en, proyectar, frase, larga };
})(typeof window !== 'undefined' ? window : globalThis);
if (typeof module !== 'undefined') module.exports = globalThis.Guia;
