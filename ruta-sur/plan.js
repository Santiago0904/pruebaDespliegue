// Tiempos y orden: cuánto dura cada tramo y cada entrega según el ritmo real, y en qué orden conviene pasar.
(function (raiz) {
  // Punto de partida mientras no hay entregas medidas: minutos por entrega y cuánto más lento se anda que en el mapa.
  const BASE = { via: 1.2, casa: 210, conj: 240 }, EXTRA = 40;
  const metros = (a, b) => Math.hypot((a.lat - b.lat) * 110574, (a.lng - b.lng) * 110970);
  const llave = (a, b) => [a.lat, a.lng, b.lat, b.lng].map(x => x.toFixed(5)).join();
  const respira = () => new Promise(r => setTimeout(r));

  const hora = (t, cada = 1) => new Date(Math.round(t / 6e4 / cada) * 6e4 * cada).toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit' }).replace(/\u202f/g, '\u00a0');

  function crear(red, ritmo, guardar) {
    const R = { via: [], casa: [], conj: [], ...ritmo }, mem = new Map();
    // mediana de lo medido, mezclada con el punto de partida mientras hay pocos datos
    const medio = t => { const s = [...R[t]].sort((a, b) => a - b), n = Math.min(s.length, 12); return n ? (BASE[t] * 4 + s[s.length >> 1] * n) / (4 + n) : BASE[t]; };
    const via = () => medio('via');
    const atender = (p, k) => k > 0 ? (p.tipo === 'conjunto' ? medio('conj') : medio('casa')) + EXTRA * (k - 1) : 0;
    function anotar(t, v) { if (!(v > 0)) return; R[t] = [...R[t], Math.round(v * 100) / 100].slice(-30); guardar && guardar(R); }
    function llegada(real, calculado) { if (calculado > 40 && real > calculado * .4 && real < calculado * 5 + 300) anotar('via', real / calculado); }
    function entrega(p, k, seg) { if (seg > 15 && seg < 1800) anotar(p.tipo === 'conjunto' ? 'conj' : 'casa', Math.max(20, seg - EXTRA * (k - 1))); }

    const lejos = (a, b) => metros(a, b) * 1.5 / 5.5; // sin camino por calle: línea recta con recargo
    const tramo = (a, b) => mem.get(llave(a, b))?.t; // segundos sin ajustar
    function camino(a, b) { const k = llave(a, b); if (!mem.has(k)) { const c = red.trazar(a, b); mem.set(k, c ? { t: c.t, m: c.m, pts: c.pts } : { t: lejos(a, b), m: metros(a, b), pts: [[a.lat, a.lng], [b.lat, b.lng]] }); } return mem.get(k); }
    const medir = (a, b) => camino(a, b).t;
    async function preparar(pares, vivo) { // calcula por ratos para no trabar la pantalla
      let t = performance.now();
      for (const [a, b] of pares) { if (!a || !b || !a.lat || !b.lat || tramo(a, b) !== undefined) continue; if (vivo && !vivo()) return false; medir(a, b); if (performance.now() - t > 22) { await respira(); t = performance.now(); } }
      return !vivo || vivo();
    }
    const tiene = l => l.every(([a, b]) => !a || !b || !a.lat || !b.lat || tramo(a, b) !== undefined);
    const pares = (L, desde) => { const o = []; let a = desde; for (const { p } of L) { if (a) o.push([a, p]); a = p; } return o; };
    function horas(L, desde, t0) { // L: [{p, k}] en orden; k: paquetes pendientes en la parada
      let t = t0, a = desde; const por = {};
      for (const { p, k } of L) { if (!p.lat) continue; if (a) t += medir(a, p) * via() * 1000; por[p.id] = t; t += atender(p, k) * 1000; a = p; }
      return { por, fin: t, ultima: a };
    }

    const pena = (r, casa) => { let v = false, c = 0; for (const i of r) if (casa(i)) v = true; else if (v) c += 1e5; return c; }; // conjuntos antes que casas
    async function ordenar(ps, ini) {
      const con = ps.filter(p => p.lat), sin = ps.filter(p => !p.lat), N = con.length; if (N < 2) return [...con, ...sin];
      const T = []; for (const a of con) { const f = red.tiempos(a, con); T.push(f.map((x, j) => isFinite(x) ? x : lejos(a, con[j]))); await respira(); }
      const T0 = ini ? red.tiempos(ini, con).map((x, j) => isFinite(x) ? x : lejos(ini, con[j])) : con.map(() => 0), casa = i => con[i].tipo !== 'conjunto';
      const costo = r => { let c = T0[r[0]] + pena(r, casa); for (let i = 1; i < r.length; i++) c += T[r[i - 1]][r[i]]; return c; };
      let mejor = null, mc = Infinity;
      for (let v = 0; v < Math.min(N, 6); v++) {
        const f = new Set(con.keys()); let u = v ? [...con.keys()].sort((a, b) => T0[a] - T0[b])[v] : null, a = []; if (u !== null) { a.push(u); f.delete(u); }
        while (f.size) { let b = null; for (const x of f) { const d = (u === null ? T0[x] : T[u][x]) + (casa(x) ? 1e4 : 0); if (b === null || d < b[1]) b = [x, d]; } a.push(u = b[0]); f.delete(u); }
        let c = costo(a), sigue = true;
        while (sigue) {
          sigue = false;
          for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) { const b = a.slice(0, i).concat(a.slice(i, j + 1).reverse(), a.slice(j + 1)), d = costo(b); if (d < c - .01) { a = b; c = d; sigue = true; } }
          for (let L = 1; L <= 3; L++) for (let i = 0; i + L <= N; i++) { const s = a.slice(i, i + L), q = a.slice(0, i).concat(a.slice(i + L)); for (let j = 0; j <= q.length; j++) { if (j === i) continue; const b = q.slice(0, j).concat(s, q.slice(j)), d = costo(b); if (d < c - .01) { a = b; c = d; sigue = true; } } }
        }
        if (c < mc) { mc = c; mejor = a; } await respira();
      }
      return [...mejor.map(i => con[i]), ...sin];
    }
    function donde(L, q, ini, desde = 0) { // en qué punto del viaje desvía menos: [posición, segundos de más]
      const D = red.tiempos(q, L).map((x, j) => isFinite(x) ? x : L[j].lat ? lejos(q, L[j]) : 0), d0 = ini ? red.tiempos(q, [ini])[0] : 0; let m = [L.length, Infinity];
      for (let i = desde; i <= L.length; i++) {
        const a = i ? L[i - 1] : ini, b = L[i], ab = a && b && a.lat && b.lat ? tramo(a, b) ?? lejos(a, b) : 0, c = (i ? D[i - 1] : isFinite(d0) ? d0 : 0) + (b ? D[i] : 0) - ab
          + pena([...L.slice(0, i), q, ...L.slice(i)], p => p.tipo !== 'conjunto') - pena(L, p => p.tipo !== 'conjunto');
        if (c < m[1]) m = [i, c];
      }
      return m;
    }
    return { via, atender, llegada, entrega, camino, medir, preparar, tiene, hora, pares, horas, ordenar, donde, medidas: () => R.casa.length + R.conj.length };
  }
  raiz.Plan = { crear, hora };
})(typeof window !== 'undefined' ? window : globalThis);
if (typeof module !== 'undefined') module.exports = globalThis.Plan;
