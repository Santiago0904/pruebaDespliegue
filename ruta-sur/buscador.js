// Buscador de direcciones del sur de Armenia (manzana y casa, calle y carrera, conjuntos).
// Lo usan la página y el armador de rutas. Datos: direcciones.json (catastro municipal + OpenStreetMap).
(function (raiz) {
  const ROM = { I: '1', II: '2', III: '3', IV: '4', V: '5', VI: '6', VII: '7', VIII: '8', IX: '9', X: '10' };
  const ORD = { PRIMERA: '1', SEGUNDA: '2', TERCERA: '3', CUARTA: '4', QUINTA: '5', SEXTA: '6' };
  const VACIAS = new Set('BARRIO BR B URB URBANIZACION UR CONJUNTO CONJ RESIDENCIAL CERRADO CR ARMENIA QUINDIO COLOMBIA DE DEL LA LAS LOS EL Y EN A AL SUR APTO APT AP APARTAMENTO TORRE TO T BLOQUE BLQ BL BQ INTERIOR INT PISO P CASA CS LOCAL PORTERIA CONDOMINIO COND PARQUE UNIDAD EDIFICIO ED NUMERO NO NRO N ENTRE CON FRENTE JUNTO CERCA ESQUINA DIAGONAL SECTOR ETAPA ET'.split(' '));
  const norm = s => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[°ºª]/g, ' ').replace(/[.,;:()/\\|"'´`_]/g, ' ').replace(/\s+/g, ' ').trim();
  const MES = 'ENERO|FEBRERO|MARZO|ABRIL|MAYO|JUNIO|JULIO|AGOSTO|SEPTIEMBRE|OCTUBRE|NOVIEMBRE|DICIEMBRE';
  const juntar = t => t.replace(/\bNUEV[OA]\s+ARMENIA\b/g, 'NUEVARMENIA').replace(new RegExp('\\b(\\d{1,2})\\s+(?:DE\\s+)?(' + MES + ')\\b', 'g'), '$1$2').replace(/\bSIETE\s+DE\s+AGOSTO\b/g, '7AGOSTO').replace(/\bVLL\b/g, 'VILLA').replace(/\bVILLA(HERMOSA|CLAUDIA|LILIANA|CAROLINA|ALEJANDRA|JULIANA|LAURA|ANDREA|XIMENA|JIMENA|CELMIRA)\b/g, 'VILLA $1').replace(/\bJIMENA\b/g, 'XIMENA').replace(/\bCASA\s+BLANCA\b/g, 'CASABLANCA').replace(/\bCIUDADORADA\b/g, 'CIUDAD DORADA');
  const rom = x => ROM[x] || x;
  const metros = (a, b, c, d) => Math.hypot((a - c) * 110574, (b - d) * 110970);

  function parecido(a, b) { // iguales, prefijo o una letra de diferencia
    if (a === b) return 1;
    if (a.length >= 4 && b.startsWith(a)) return .9;
    if (b.length >= 4 && a.startsWith(b)) return .8;
    if (a.length < 5 || b.length < 5 || Math.abs(a.length - b.length) > 1) return 0;
    let i = 0, j = 0, e = 0;
    while (i < a.length && j < b.length) {
      if (a[i] === b[j]) { i++; j++; continue; }
      if (++e > 1) return 0;
      if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; }
    }
    return e + (a.length - i) + (b.length - j) <= 1 ? .75 : 0;
  }

  function leer(texto) { // separa manzana, casa, etapa, sector, vía y palabras del barrio
    let t = ' ' + juntar(norm(texto).replace(/#/g, ' # ').replace(/\b(MZ|MZA|MZNA|MANZANA|CS|CASA|LT|LOTE|ET|ETAPA)(\d)/g, '$1 $2').replace(/\bS\s?N\b/g, ' ')) + ' ';
    const r = { mz: '', casa: '', et: '', sec: '', via: '', cruce: '', placa: '', palabras: [] };
    let m;
    const saca = rx => { m = t.match(rx); if (m) t = t.replace(m[0], ' '); return m; };
    if (saca(/ (?:ETAPA|ETP|ET)\s*(\d{1,2}|[IVX]+)(?= )/)) r.et = rom(m[1]);
    else if (saca(/ (\d)\s*(?:RA|DA|ERA|TA|A|ERO|DO)?\s*(?:ETAPA|ETP|ET)(?= )/)) r.et = m[1];
    else if (saca(/ (PRIMERA|SEGUNDA|TERCERA|CUARTA|QUINTA|SEXTA)\s+(?:ETAPA|ETP|ET)(?= )/)) r.et = ORD[m[1]];
    if (saca(/ SECTOR\s*(\d{1,2}|[IVX]+)(?= )/)) r.sec = rom(m[1]);
    if (saca(/ (?:MANZANA|MANZ|MZNA|MZA|MZ|M)(?=[ #\d])\s*#?\s*(\d{1,3}\s?[A-Z](?= )|\d{1,3}|[A-Z]{1,2}\s?\d{1,2}|[A-Z]{1,2})(?=[ -])/)) {
      r.mz = m[1].replace(/\s/g, '');
      if (saca(/ (?:CASA|CSA|CS|CA|C|LOTE|LT|LO|#|NUMERO|NRO|NO|N)(?=[ #\d])\s*#?\s*(\d{1,3}\s?[A-Z]?|[A-Z]\d{0,2})(?= )/) || saca(/ -?\s*(\d{1,3}\s?[A-Z]?)(?= )/)) r.casa = m[1].replace(/\s/g, '');
    } else if (saca(/ (CRA|CARRERA|KRA|KR|CR|K|CLLE|CLL|CALLE|CL|C|DIAGONAL|DIAG|DG|TRANSVERSAL|TRANSV|TV|TR|AVENIDA|AVDA|AV)\s*(\d{1,3}\s?[A-Z]?(?: BIS)?)\s*(?:#|NO|NRO|N|NUMERO|CON|CALLE|CL|CRA|CARRERA)?\s*(\d{1,3}\s?[A-Z]?(?: BIS)?)\s*(?:-|\s)\s*(\d{1,3})(?= )/)) {
      const L = m[1]; r.via = (/^(CRA|CARRERA|KRA|KR|CR|K)$/.test(L) ? 'K' : /^C/.test(L) ? 'C' : /^D/.test(L) ? 'D' : /^T/.test(L) ? 'T' : 'A') + m[2].replace(/\s/g, '');
      r.cruce = m[3].replace(/\s/g, ''); r.placa = +m[4];
      if (saca(/ (?:CASA|CS)\s*#?\s*(\d{1,3}\s?[A-Z]?)(?= )/)) r.casa = m[1].replace(/\s/g, '');
    }
    t = t.replace(/ (?:TORRE|TO|T|BLOQUE|BLQ|BL|BQ|APTO|APT|AP|APARTAMENTO|INTERIOR|INT|PISO|LOCAL)\s*#?\s*[A-Z]?\d*[A-Z]?(?= )/g, ' ');
    r.palabras = t.split(' ').filter(w => w && w !== '#' && w !== '-' && !VACIAS.has(w) && w.length > 1 && !/^\d+$/.test(w));
    return r;
  }

  function crear(D) {
    const [L0, G0] = D.base, un = (a, b) => [L0 + a / 1e5, G0 + b / 1e5];
    const pal = s => juntar(norm(s)).split(' ').filter(w => w && !VACIAS.has(w));
    const gr = D.mz.map(g => ({ n: g[0], et: g[1], sec: g[2], c: un(g[3], g[4]), k: g[5], m: g[6], w: pal(g[0]), cache: {} }));
    const cj = D.conj.map(c => ({ n: c[0], dir: c[1], u: c[2], p: c[3] == null ? null : un(c[3], c[4]), w: pal(c[0]), otros: pal(c[5]) }));
    const ba = D.barrios.map(b => ({ n: b[0], p: un(b[1], b[2]), w: pal(b[0]) }));
    const casas = (g, mz) => g.cache[mz] || (g.cache[mz] = (g.m[mz] || '').split(';').filter(Boolean).map(x => { const [c, a, b] = x.split(','); const p = un(+a, +b); return { c, lat: p[0], lng: p[1] }; }));
    const nombre = g => g.n + (g.et ? ', etapa ' + g.et : '') + (g.sec ? ', sector ' + g.sec : '');
    const veces = {}; new Set([...gr.map(g => g.n), ...cj.map(c => c.n)]).forEach(n => new Set(pal(n)).forEach(w => veces[w] = (veces[w] || 0) + 1));
    const peso = w => 1 / (1 + Math.log(veces[w] || 1) * 1.3); // "villa" o "bosques" pesan menos que "hermosa"
    const puntos = (q, w, otros = []) => { // qué tanto coincide el nombre
      if (!q.length || !w.length) return 0;
      let s = 0, tq = 0;
      for (const a of q) { let mejor = 0, pw = peso(a); for (const b of w) { const k = parecido(a, b); if (k > mejor) { mejor = k; pw = peso(b); } } if (!mejor && otros.some(b => parecido(a, b))) continue; s += mejor * pw; tq += pw; }
      let c = 0, tc = 0; for (const b of w) { const pw = peso(b); tc += pw; if (q.some(a => parecido(a, b))) c += pw; }
      return s ? s / tq * .65 + c / tc * .35 : 0;
    };
    const medio = l => { const a = l.map(x => x.lat).sort((x, y) => x - y), b = l.map(x => x.lng).sort((x, y) => x - y); return [a[a.length >> 1], b[b.length >> 1]]; };

    function vias(r) {
      const t = D.vias[r.via]; if (!t) return null;
      const l = t.split(';').map(x => { const [n, a, b] = x.split(','), i = n.lastIndexOf('-'); return { x: n.slice(0, i), p: +n.slice(i + 1), q: un(+a, +b), n }; });
      const igual = l.filter(v => v.x === r.cruce);
      const ex = igual.find(v => v.p === r.placa); if (ex) return { q: ex.q, prec: 'exacta', n: ex.n };
      const mismos = igual.filter(v => v.p % 2 === r.placa % 2), c = (mismos.length ? mismos : igual).sort((a, b) => Math.abs(a.p - r.placa) - Math.abs(b.p - r.placa))[0];
      if (c) return { q: c.q, prec: Math.abs(c.p - r.placa) <= 12 ? 'cercana' : 'cuadra', n: c.n };
      const num = parseInt(r.cruce), k = l.filter(v => Math.abs(parseInt(v.x) - num) <= 1).sort((a, b) => Math.abs(parseInt(a.x) - num) - Math.abs(parseInt(b.x) - num))[0];
      return k ? { q: k.q, prec: 'sector', n: k.n } : null;
    }
    const pl2 = x => { const i = x.lastIndexOf('-'); return x.slice(0, i + 1) + x.slice(i + 1).padStart(2, '0'); };
    const verVia = v => ({ K: 'Carrera ', C: 'Calle ', D: 'Diagonal ', T: 'Transversal ', A: 'Avenida ' }[v[0]] + v.slice(1));

    function buscar(texto, max = 8) {
      const r = leer(texto), out = [];
      if (r.mz) {
        for (const g of gr) {
          let s = puntos(r.palabras, g.w); if (r.palabras.length && s < .5) continue;
          const claves = Object.keys(g.m), mz = claves.includes(r.mz) ? r.mz : claves.find(k => k.split(' ')[0] === r.mz);
          if (!mz) { if (r.palabras.length && s > .75) out.push({ tipo: 'barrio', s: s - .5, titulo: 'Manzana ' + r.mz + ' no aparece', lugar: nombre(g), lat: g.c[0], lng: g.c[1], prec: 'barrio' }); continue; }
          if (r.et && g.et) s += g.et === r.et ? .3 : -.35; else if (r.et) s -= .08;
          if (r.sec && g.sec) s += g.sec === r.sec ? .3 : -.35;
          const l = casas(g, mz), h = l.filter(x => r.casa && x.c.replace('*', '') === r.casa);
          if (h.length) h.forEach((x, i) => out.push({ tipo: 'casa', s: s + .2 - i * .01, titulo: 'Mz ' + mz + ' Casa ' + r.casa, lugar: nombre(g), lat: x.lat, lng: x.lng, prec: 'exacta', mz, casa: x.c }));
          else {
            const n = parseInt(r.casa), v = n ? l.filter(x => parseInt(x.c)).sort((a, b) => Math.abs(parseInt(a.c) - n) - Math.abs(parseInt(b.c) - n))[0] : null, p = v && Math.abs(parseInt(v.c) - n) <= 2 ? [v.lat, v.lng] : medio(l);
            out.push({ tipo: 'manzana', s, titulo: 'Mz ' + mz + (r.casa ? ' Casa ' + r.casa : ''), lugar: nombre(g), lat: p[0], lng: p[1], prec: r.casa ? 'manzana' : 'exacta', mz, casa: r.casa });
          }
        }
      }
      if (r.via) {
        const v = vias(r);
        if (v) out.push({ tipo: 'via', s: v.prec === 'exacta' ? 1.3 : v.prec === 'cercana' ? 1.1 : .7, titulo: verVia(r.via) + ' # ' + r.cruce + '-' + String(r.placa).padStart(2, '0') + (r.casa ? ' Casa ' + r.casa : ''), lugar: v.prec === 'exacta' ? '' : 'Lo más cerca: ' + verVia(r.via) + ' # ' + pl2(v.n), lat: v.q[0], lng: v.q[1], prec: v.prec });
      }
      if (r.palabras.length && (!r.mz || !out.some(o => o.prec === 'exacta'))) {
        for (const c of cj) {
          let s = Math.max(puntos(r.palabras, c.w, c.otros), r.palabras.length === 1 && c.otros.some(o => parecido(r.palabras[0], o) >= .9) ? .62 : 0);
          if (r.via && c.dir === r.via + ' ' + r.cruce + '-' + r.placa) s = Math.max(s, .9) + .5;
          if (s < .5) continue;
          out.push({ tipo: 'conjunto', s: s + .15 + Math.min(c.u, 400) / 4000, titulo: c.n, lugar: c.dir ? verVia(c.dir.split(' ')[0]) + ' # ' + pl2(c.dir.split(' ')[1]) : 'Conjunto', lat: c.p && c.p[0], lng: c.p && c.p[1], prec: c.p ? 'conjunto' : 'nombre' });
        }
        if (!r.via) for (const b of ba) { const s = puntos(r.palabras, b.w); if (s >= .6) out.push({ tipo: 'barrio', s: s + .02, titulo: b.n, lugar: 'Barrio', lat: b.p[0], lng: b.p[1], prec: 'barrio' }); }
      } else if (r.via) for (const c of cj) if (c.dir === r.via + ' ' + r.cruce + '-' + r.placa) out.push({ tipo: 'conjunto', s: 1.4, titulo: c.n, lugar: verVia(r.via) + ' # ' + pl2(r.cruce + '-' + r.placa), lat: c.p && c.p[0], lng: c.p && c.p[1], prec: c.p ? 'conjunto' : 'nombre' });
      out.sort((a, b) => b.s - a.s);
      if (out.length) { const tope = out[0].s; for (let i = out.length - 1; i > 0; i--) if (out[i].s < tope - .45) out.splice(i, 1); }
      const vistos = []; // quita repetidos en el mismo punto
      for (const o of out) if (!vistos.some(v => (v.titulo === o.titulo && v.lugar === o.lugar && v.prec !== 'exacta') || (o.lat && v.lat && v.tipo === o.tipo && o.tipo === 'conjunto' && metros(v.lat, v.lng, o.lat, o.lng) < 60))) vistos.push(o);
      return { leido: r, res: vistos.slice(0, max) };
    }

    let mzs = null; // todas las manzanas con su centro, para el croquis
    function alrededor(lat, lng, radio) {
      if (!mzs) { mzs = []; for (const g of gr) for (const mz in g.m) { const l = casas(g, mz); if (l.length) { const c = medio(l); mzs.push({ g, mz, l, lat: c[0], lng: c[1] }); } } }
      return mzs.filter(m => metros(m.lat, m.lng, lat, lng) < radio + 70);
    }
    return { buscar, leer, alrededor, metros, grupos: gr, conjuntos: cj, barrios: ba, casas, nombre };
  }
  raiz.Buscador = { crear, leer, norm, metros };
})(typeof window !== 'undefined' ? window : globalThis);
if (typeof module !== 'undefined') module.exports = globalThis.Buscador;
