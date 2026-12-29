// Estado de la ruta, guardado y reglas de reparto. No dibuja nada: cuando algo cambia llama a E.cambio().
export const FUERA = !window.claude; // abierta en Safari, con GPS y cámara; dentro de Claude solo hay simulación
export const CAMARA = FUERA && 'indexedDB' in window;
export const PAGINA = 'https://santiago0904.github.io/pruebaDespliegue/ruta-sur/';
export const CAP = 25;
export const MOTIVOS = ['Intento de entrega, no había nadie', 'Dirección incompleta', 'Dirección no existe', 'Desconocido', 'Cambió de domicilio', 'No lo recibió', 'Otro'];
export const OTRAVEZ = new Set([MOTIVOS[0], MOTIVOS[6]]); // se vuelve a intentar
export const PORLEER = new Set([MOTIVOS[1], MOTIVOS[2]]); // primero hay que aclarar la dirección
const { Buscador, Guia, Plan } = window;

export const LS = {
  get(k, d) { try { return JSON.parse(localStorage.getItem('rutasur.' + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('rutasur.' + k, JSON.stringify(v)); } catch { } },
};
const clonar = o => JSON.parse(JSON.stringify(o));

export const E = {
  viajes: LS.get('viajes', []), sueltos: LS.get('sueltos', []), zona: LS.get('zona', []),
  servidor: LS.get('estado', {}), pend: LS.get('pend', {}), maleta: LS.get('maleta', {}),
  base: LS.get('base', null), jornada: LS.get('jornada', { ini: '08:00', fin: '18:00' }), actual: LS.get('actual', null),
  cargado: false, deshacer: null, donde: null, calc: null, enlace: '',
  B: null, red: null, plan: null, guiando: false,
  cambio() { }, avisar() { }, horas() { }, alRecibir() { },
};
E.cargado = E.viajes.length > 0;

/* ---------- consultas ---------- */
export const est = id => id in E.pend ? E.pend[id] : E.servidor[id];
export const paquetes = v => v.paradas.flatMap(p => p.pk);
export const faltan = p => p.pk.filter(k => !est(k.id));
export const abierto = v => paquetes(v).some(k => !est(k.id));
export const elegir = () => E.viajes.find(x => x.n === E.actual) || E.viajes.find(abierto) || E.viajes[0];
export const porLlevar = v => v.paradas.flatMap(p => faltan(p).map(k => ({ k, p })));
export const buscarParada = id => E.viajes.flatMap(v => v.paradas).find(p => p.id === id);
export const NADA = { n: '', nom: '', paradas: [] };
export const todos = () => [
  ...E.viajes.flatMap(v => v.paradas.flatMap(p => p.pk.map(k => ({ k, p, v })))),
  ...E.sueltos.map(k => ({ k, p: { id: '', nom: k.txt || 'Dirección por revisar', o: '' }, v: NADA })),
];
export const otroViaje = v => E.viajes.find(x => x.n > v.n && abierto(x)) || E.viajes.find(x => x.n !== v.n && abierto(x)) || null;
export function irAViaje(n) { E.actual = n; LS.set('actual', n); }

/* ---------- mapa ---------- */
let cargaMapa = null;
const traer = f => fetch(f + '?v=7').then(r => { if (!r.ok) throw new Error(f); return r.json(); });
export function cargarMapa() {
  return cargaMapa || (cargaMapa = Promise.all(['direcciones.json', 'red.json'].map(traer)).then(([d, c]) => {
    E.B = Buscador.crear(d); E.red = Guia.crearRed(c); E.plan = Plan.crear(E.red, LS.get('ritmo', {}), r => LS.set('ritmo', r));
  }).catch(e => { cargaMapa = null; throw e; }));
}

/* ---------- guardado ---------- */
let db = null, enNube = new Set(), enviando = false;
export function guardarViajes() {
  LS.set('viajes', E.viajes); LS.set('sueltos', E.sueltos); armarEnlace();
  if (FUERA || !db) return;
  const falla = () => E.avisar('No se guardó el cambio. Revisa la señal.'), hay = new Set(E.viajes.map(x => x.n));
  E.viajes.forEach(x => db.doc('viajes/v' + x.n).set(clonar(x)).catch(falla));
  enNube.forEach(n => { if (!hay.has(n)) db.doc('viajes/v' + n).delete().catch(falla); }); enNube = hay;
  db.doc('meta/sueltos').set({ l: clonar(E.sueltos) }).catch(falla);
}
export async function enviar() { // sube las marcas; sin señal quedan en el celular y se reintenta
  if (FUERA) { Object.assign(E.servidor, E.pend); for (const k in E.servidor) if (!E.servidor[k]) delete E.servidor[k]; E.pend = {}; LS.set('estado', E.servidor); LS.set('pend', E.pend); return; }
  if (!db || enviando) return; enviando = true; let falla = false;
  for (const id of Object.keys(E.pend)) {
    const v = E.pend[id];
    try {
      const r = db.doc('estado/' + id); if (v) await r.set(v); else await r.delete();
      if (v) E.servidor[id] = v; else delete E.servidor[id];
      if (E.pend[id] === v) delete E.pend[id];
      LS.set('pend', E.pend); LS.set('estado', E.servidor);
    } catch { falla = true; break; }
  }
  enviando = false; if (falla) E.avisar('Sin señal. Tus marcas quedan en el celular y se guardan apenas vuelva.');
  if (Object.keys(E.pend).length) setTimeout(enviar, falla ? 8000 : 50);
}
export function marcar(ids, e, m) { // e: ok, no, conf o null para quitar la marca
  const h = new Date().toISOString(); for (const id of ids) E.pend[id] = e ? { e, m: m || '', h } : null;
  LS.set('pend', E.pend); E.deshacer = null; soltarEnlace();
  if (!E.guiando) { const v = e && E.viajes.find(x => paquetes(x).some(k => ids.includes(k.id))); if (v) cerrarViaje(v.n); E.cambio(); }
  enviar();
}
export function guardarMaleta() { LS.set('maleta', E.maleta); if (Object.keys(E.maleta).length) soltarEnlace(); }

/* ---------- punto de carga ---------- */
export function ponerSalida(q, v) { // v: el viaje que está empezando. Sin v, lo guardó él a mano y ya no cambia solo
  if (v) {
    if ((E.base && !E.base.auto) || esPrueba(v) || paquetes(v).some(k => est(k.id))) return null; // lo que él puso manda, y a mitad de un viaje ya no está donde cargó
    const p = v.paradas.find(x => x.lat && faltan(x).length); if (p && Buscador.metros(p.lat, p.lng, q.lat, q.lng) < 100) return null;
  }
  E.base = { lat: +q.lat.toFixed(6), lng: +q.lng.toFixed(6), h: new Date().toISOString(), ...(v ? { auto: 1 } : {}) }; LS.set('base', E.base); return E.base;
}
export function quitarSalida() { E.base = null; LS.set('base', null); }

/* ---------- mover paquetes entre viajes ---------- */
const centro = p => { const o = p.o0 || p; return { lat: o.clat ?? o.lat, lng: o.clng ?? o.lng }; }; // el punto del mapa, sin correcciones
const mismo = (a, b) => { const x = centro(a), y = centro(b); return !!x.lat && !!y.lat && Buscador.metros(x.lat, x.lng, y.lat, y.lng) < 4; };
const respaldo = marcas => ({ v: JSON.stringify(E.viajes), s: JSON.stringify(E.sueltos), m: marcas || null });
function otroN() { const n = Math.max(LS.get('maxn', 0), 0, ...E.viajes.map(x => x.n)) + 1; LS.set('maxn', n); return n; } // no se repite: ya está escrito en los paquetes
function quitar(ids) { // la guía abierta conserva su copia de las paradas
  E.viajes = clonar(E.viajes).map(v => ({ ...v, paradas: v.paradas.map(p => ({ ...p, pk: p.pk.filter(k => !ids.has(k.id)) })).filter(p => p.pk.length) })).filter(v => v.paradas.length);
  E.sueltos = E.sueltos.filter(k => !ids.has(k.id));
}
function meter(p, pk, { tras = 0, nom = 'Lo que no cupo', ini } = {}) { // al viaje abierto donde menos desvía, o a la misma parada si ya existe
  const V = E.viajes.filter(v => v.n > tras && abierto(v)), carga = v => porLlevar(v).length; let m = null;
  for (const v of V) { const q = v.paradas.find(x => mismo(x, p)); if (q && carga(v) + pk.length <= CAP + 2) { q.pk.push(...pk); return [v, q]; } }
  for (const v of V) {
    if (carga(v) + pk.length > CAP) continue; const L = v.paradas; let d = 0; L.forEach((x, i) => { if (!faltan(x).length) d = i + 1; });
    const [i, c] = E.plan ? E.plan.donde(L, p, E.base || v.ini || null, d) : [L.length, 0]; if (!m || c < m.c) m = { v, i, c };
  }
  if (!m) { const v = { n: otroN(), nom, dia: '', km: 0, paradas: [], ...(ini ? { ini } : {}) }; E.viajes.push(v); m = { v, i: 0 }; }
  const q = { ...p, id: 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), o: Math.max(0, ...m.v.paradas.map(x => x.o)) + 1, pk };
  m.v.paradas.splice(m.i, 0, q); return [m.v, q];
}
export function noCabe(id) {
  const v = elegir(), p = v.paradas.find(x => x.pk.some(k => k.id === id)); if (!p) return; const k = p.pk.find(x => x.id === id), copia = respaldo();
  quitar(new Set([id])); const [w, q] = meter(p, [k], { tras: v.n, ini: v.ini }); delete E.maleta[id]; guardarMaleta();
  E.deshacer = { ...copia, t: `El ${k.u || 'paquete'} pasó al viaje ${w.n}. Escríbele el código`, c: w.n + '-' + q.o }; guardarViajes(); E.cambio();
}
export function deshacer() {
  const d = E.deshacer; if (!d) return; E.viajes = JSON.parse(d.v); E.sueltos = JSON.parse(d.s);
  if (d.m) { Object.assign(E.pend, d.m); LS.set('pend', E.pend); enviar(); } E.deshacer = null; guardarViajes(); E.cambio();
}

/* ---------- direcciones por revisar ---------- */
export function gruposDuda() { // la misma persona con la misma dirección se resuelve de una vez
  const m = new Map(), mete = (k, p, v) => { const c = [p ? p.id : '', k.txt || '', k.nom || ''].join('|'); if (!m.has(c)) m.set(c, { c, p, v, txt: k.txt || (p ? p.dir || p.nom : ''), duda: k.duda || 'No la encontré en el mapa.', l: [] }); m.get(c).l.push(k); };
  E.sueltos.forEach(k => { if (!est(k.id)) mete(k, null, null); });
  E.viajes.forEach(v => v.paradas.forEach(p => p.pk.forEach(k => { if (k.duda && !est(k.id)) mete(k, p, v); })));
  return [...m.values()];
}
export const opciones = t => E.B && String(t).trim().length > 2 ? E.B.buscar(t, 6).res.filter(r => r.lat) : [];
export const aproximado = r => r.tipo === 'manzana' && !r.casa ? 'Falta el número de la casa.' : ({ cuadra: 'Es la misma cuadra, no la casa exacta.', manzana: 'La casa no sale en el mapa; el punto es la manzana.', sector: 'Es solo el sector.', barrio: 'Es solo el barrio.' })[r.prec] || '';
export function paradaDe(r) { // una parada nueva a partir de un resultado del buscador
  const conj = r.tipo === 'conjunto', calle = r.tipo === 'via', barrio = r.tipo === 'barrio', sitio = r.lugar.split(',')[0];
  const p = {
    nom: conj ? (/^(conjunto|condominio|edificio|urbanizaci|unidad|torres? )/i.test(r.titulo) ? '' : 'Conjunto ') + r.titulo : calle || barrio ? r.titulo : sitio + ', ' + r.titulo,
    tipo: conj ? 'conjunto' : 'casa', dir: conj ? r.lugar : calle ? r.titulo : barrio ? 'Barrio ' + r.titulo : 'Barrio ' + r.lugar + ', ' + r.titulo,
    bar: conj || calle ? '' : sitio, casa: String(r.casa || '').replace('*', ''), lat: r.lat, lng: r.lng, nota: '', ...(aproximado(r) ? { apr: aproximado(r) } : {}),
  };
  const via = conj && Buscador.leer(r.lugar).via; // al conjunto se entra por la calle de su dirección
  if (via && E.red) { const q = E.red.pegar(r.lat, r.lng, via), d = q ? Buscador.metros(q.lat, q.lng, r.lat, r.lng) : 0; if (d > 5 && d < 170) Object.assign(p, { lat: q.lat, lng: q.lng, clat: r.lat, clng: r.lng }); }
  return p;
}
export function ubicar(c, r) {
  const x = gruposDuda().find(y => y.c === c); if (!x || !r) return; const copia = respaldo(), u = x.l.map(k => k.u || '????').join(', ');
  quitar(new Set(x.l.map(k => k.id))); const [v, q] = meter(paradaDe(r), x.l.map(k => { const z = { ...k }; delete z.duda; return z; }), { nom: 'Direcciones aclaradas', ini: x.v && x.v.ini });
  aplicarZona(); E.deshacer = { ...copia, t: `El ${u} quedó en el viaje ${v.n}. Escríbele el código`, c: v.n + '-' + q.o }; guardarViajes(); E.cambio();
}
export function dejarAhi(c) {
  const x = gruposDuda().find(y => y.c === c); if (!x) return; const copia = respaldo(), ids = new Set(x.l.map(k => k.id));
  E.viajes = clonar(E.viajes); E.viajes.forEach(v => paquetes(v).forEach(k => { if (ids.has(k.id)) delete k.duda; })); aplicarZona();
  E.deshacer = { ...copia, t: `El ${x.l.map(k => k.u || '????').join(', ')} se queda en ${x.p.nom}.`, c: '' }; guardarViajes(); E.cambio();
}

/* ---------- la prueba: paquetes inventados ---------- */
// No se mezcla con lo de verdad: no entra si ya hay viajes reales y se borra sola cuando llegan.
export const dePrueba = id => /^s\d{1,2}$/.test(id); // así se llaman los inventados; los reales llevan su serial
export const esPrueba = v => paquetes(v).some(k => dePrueba(k.id));
async function quitarPrueba() { // paquetes, marcas, notas y fotos de la prueba
  quitar(new Set(todos().map(x => x.k.id).filter(dePrueba))); E.zona = E.zona.filter(z => !z.demo); aplicarZona();
  for (const o of [E.servidor, E.pend, E.maleta]) for (const id in o) if (dePrueba(id)) delete o[id];
  LS.set('viajes', E.viajes); LS.set('sueltos', E.sueltos); LS.set('zona', E.zona); LS.set('estado', E.servidor); LS.set('pend', E.pend); guardarMaleta(); E.deshacer = null; E.calc = null;
  if (!E.viajes.length) { LS.set('maxn', 0); LS.set('lote', ''); irAViaje(null); }
  try { const l = (await window.Fotos.lista()).filter(f => f.pk.every(dePrueba)); if (l.length) await window.Fotos.borrar(l); } catch { }
}

/* ---------- segunda vuelta ---------- */
export function repasar(a, b) { // a: se vuelve a intentar; b: primero hay que aclarar la dirección
  if (!a.length && !b.length) return null;
  const m = Object.fromEntries([...a, ...b].map(k => [k.id, est(k.id)])), copia = respaldo(m), de = {};
  E.viajes.forEach(v => v.paradas.forEach(p => p.pk.forEach(k => { if (m[k.id]) de[k.id] = { p, ini: v.ini }; })));
  quitar(new Set(Object.keys(m))); const otra = k => ({ ...k, int: [...(k.int || []), { h: m[k.id].h, m: m[k.id].m }] });
  b.forEach(k => E.sueltos.push({ ...otra(k), txt: k.txt || de[k.id].p.dir || de[k.id].p.nom, duda: 'No se pudo entregar: ' + m[k.id].m.toLowerCase() + '.' }));
  let w = null;
  if (a.length) {
    w = E.viajes.find(x => x.sv && !paquetes(x).some(k => est(k.id) || E.maleta[k.id])); // la que ya empezó no se toca
    if (!w) E.viajes.push(w = { n: otroN(), nom: 'Segunda vuelta', dia: '', km: 0, sv: 1, paradas: [], ...(de[a[0].id].ini ? { ini: de[a[0].id].ini } : {}) });
    a.forEach(k => { const p = de[k.id].p; let q = w.paradas.find(x => mismo(x, p)); if (!q) w.paradas.push(q = { ...p, id: 'r' + w.n + '-' + k.id, o: w.paradas.length + 1, pk: [] }); q.pk.push(otra(k)); });
  }
  Object.keys(m).forEach(id => { E.pend[id] = null; delete E.maleta[id]; }); LS.set('pend', E.pend); guardarMaleta(); enviar(); guardarViajes(); if (w) ordenarVuelta(w.n);
  E.deshacer = { ...copia, t: [a.length ? (a.length === 1 ? '1 paquete pasó' : a.length + ' paquetes pasaron') + ' al viaje ' + w.n + ', la segunda vuelta.' : '', b.length ? (b.length === 1 ? '1 quedó' : b.length + ' quedaron') + ' en direcciones por revisar.' : ''].filter(Boolean).join(' '), c: '' };
  return { vuelta: a.length, viaje: w && w.n, revisar: b.length };
}
export function cerrarViaje(n) { // al terminar un viaje, lo que no se pudo entregar busca otra oportunidad
  const v = E.viajes.find(x => x.n === n); if (!v || abierto(v)) return null; const no = paquetes(v).filter(k => est(k.id).e === 'no');
  return repasar(v.sv ? [] : no.filter(k => OTRAVEZ.has(est(k.id).m)), no.filter(k => PORLEER.has(est(k.id).m)));
}
async function ordenarVuelta(n) {
  try { await cargarMapa(); } catch { return; } const v = E.viajes.find(x => x.n === n); if (!v) return;
  const o = await E.plan.ordenar(v.paradas, E.base || v.ini || null), w = E.viajes.find(x => x.n === n);
  if (!w || w.paradas.length !== o.length || paquetes(w).some(k => est(k.id) || E.maleta[k.id])) return;
  const L = o.map((p, i) => ({ ...w.paradas.find(x => x.id === p.id), o: i + 1 })); if (L.some(p => !p.pk)) return;
  w.paradas = L; const ini = E.base || w.ini; w.km = +(L.reduce((t, p, i) => { const a = i ? L[i - 1] : ini, c = a && p.lat ? E.plan.camino(a, p) : null; return t + (c ? c.m : 0); }, 0) / 1000).toFixed(1); guardarViajes(); E.cambio();
}

/* ---------- horas de llegada ---------- */
export const minutos = t => { const [h, m] = String(t).split(':'); return (+h || 0) * 60 + (+m || 0); };
export const alMinuto = (t, m) => { const d = new Date(t); d.setHours(0, m, 0, 0); return +d; };
const lista = v => v.paradas.map(p => ({ p, k: faltan(p).length })).filter(x => x.k && x.p.lat);
const ultimaMarca = v => { let u = null; v.paradas.forEach(p => p.pk.forEach(k => { const e = est(k.id); if (e && e.h && (!u || e.h > u.h)) u = { h: e.h, p }; })); return u; };
let vez = 0;
export async function calcular() {
  const yo = ++vez, vivo = () => yo === vez && !E.guiando, { plan, jornada } = E; if (!plan || E.guiando || !E.viajes.length) return;
  const v = elegir(), ah = Date.now(), quedan = E.viajes.filter(x => lista(x).length).sort((a, b) => (b === v && ultimaMarca(b) ? 1 : 0) - (a === v && ultimaMarca(a) ? 1 : 0) || a.n - b.n);
  const u = ultimaMarca(v), va = !!u && ah - new Date(u.h) < 90 * 6e4, ini0 = minutos(jornada.ini), fin0 = minutos(jornada.fin), i = alMinuto(ah, ini0), f = alMinuto(ah, fin0), manana = t => alMinuto(t + 26 * 36e5, ini0);
  const t0 = va || (ah >= i && ah < f) ? ah : ah < i ? i : manana(i), b = E.base || v.ini || null, de = E.donde && ah - E.donde.t < 9e5 ? E.donde : va && u.p.lat ? u.p : b, L = lista(v);
  let r = { n: v.n, por: {}, fin: 0, t0, ya: t0 === ah, va, dias: null };
  if (L.length) { if (!await plan.preparar(plan.pares(L, de), vivo)) return; r = { ...r, ...plan.horas(L, de, t0) }; } E.calc = r; E.horas();
  let t = t0, a = quedan[0] === v ? de : b; const dias = [];
  for (const x of quedan) { // los viajes en orden, volviendo a cargar entre uno y otro
    const M = lista(x); if (!await plan.preparar([...plan.pares(M, a), ...plan.pares(M, b)], vivo)) return; let h = plan.horas(M, a, t); const ini = alMinuto(t, ini0);
    if (h.fin > alMinuto(t, fin0) && t > ini && !(x === v && va)) { t = manana(ini); h = plan.horas(M, b, t); }
    dias.push({ n: x.n, ini: t, fin: h.fin }); if (b && !await plan.preparar([[h.ultima, b]], vivo)) return;
    t = h.fin + (b ? plan.medir(h.ultima, b) * plan.via() * 1000 : 6e5) + 9e5; a = b; // 15 minutos para empacar
  }
  E.calc = { ...r, dias }; E.horas();
}

/* ---------- memoria de la zona ---------- */
export const enZona = p => E.zona.find(z => mismo({ lat: z.la, lng: z.lo }, p));
function aplicarA(p) { // pone la puerta corregida y la nota; si se borran, vuelve al punto del mapa
  if (p.o0) { const o = p.o0; ['o0', 'pta', 'clat', 'clng'].forEach(c => delete p[c]); Object.assign(p, o); } const z = p.lat ? enZona(p) : null;
  if (z && z.lat) { p.o0 = { lat: p.lat, lng: p.lng, ...(p.clat ? { clat: p.clat, clng: p.clng } : {}) }; delete p.clat; delete p.clng; p.lat = z.lat; p.lng = z.lng; p.pta = 1; }
  if (z && z.nota) p.zn = z.nota; else delete p.zn;
  const d = p.pk.find(k => k.duda && !est(k.id)), ap = d ? d.duda : p.pta ? '' : p.apr; if (ap) p.duda = ap; else delete p.duda;
}
export const aplicarZona = () => E.viajes.forEach(v => v.paradas.forEach(aplicarA));
export function guardarZona(p, c) {
  let z = enZona(p); const o = centro(p);
  if (!z) E.zona.push(z = { id: 'z' + Math.round(o.lat * 1e5) + '-' + Math.round(-o.lng * 1e5), la: o.lat, lo: o.lng, nom: p.nom, dir: p.dir || p.bar || '', ...(p.pk && p.pk.length && p.pk.every(k => dePrueba(k.id)) ? { demo: 1 } : {}) });
  Object.assign(z, c, { h: new Date().toISOString() }); for (const k of ['nota', 'lat', 'lng']) if (!z[k]) delete z[k];
  const nada = !z.nota && !z.lat; if (nada) E.zona = E.zona.filter(x => x !== z); LS.set('zona', E.zona);
  if (!FUERA && db) { const r = db.doc('zona/' + z.id); (nada ? r.delete() : r.set({ ...z })).catch(() => E.avisar('No se guardó la nota. Revisa la señal.')); }
  aplicarZona(); aplicarA(p); if (FUERA) LS.set('viajes', E.viajes); armarEnlace();
}
export const ubicacion = () => new Promise(ok => navigator.geolocation ? navigator.geolocation.getCurrentPosition(q => ok(E.donde = { lat: q.coords.latitude, lng: q.coords.longitude, ac: q.coords.accuracy, t: Date.now() }), () => ok(null), { enableHighAccuracy: true, timeout: 9000, maximumAge: 3000 }) : ok(null));
export function ponerPuerta(p, q) { // guarda el punto donde está parado; devuelve lo que pasó
  if (!q) return 'Todavía no tengo tu ubicación. Espera unos segundos y vuelve a tocar.';
  if (q.ac > 35) return `El GPS está impreciso, con unos ${Math.round(q.ac)} metros de error. Sal a un lugar abierto y vuelve a tocar.`;
  const o = centro(p), m = o.lat ? Buscador.metros(o.lat, o.lng, q.lat, q.lng) : 0; if (m > 800) return `Estás a ${Guia.larga(m)} de esa dirección, así que no guardé el punto.`;
  guardarZona(p, { lat: +q.lat.toFixed(6), lng: +q.lng.toFixed(6) }); return 'Guardado. La próxima vez te llevo a este punto.';
}
export function unirZona(l) {
  let n = 0; (Array.isArray(l) ? l : []).forEach(z => { if (!z || !z.id || !z.la || !z.lo) return; const x = E.zona.find(y => y.id === z.id); if (!x) E.zona.push(z); else if ((z.h || '') > (x.h || '')) Object.assign(x, z); else return; n++; });
  LS.set('zona', E.zona); aplicarZona(); return n;
}

/* ---------- enlace para Safari: los datos van después del #, que nunca sale del celular ---------- */
const a64 = u => { let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const de64 = t => Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const tubo = async (u, t) => new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(t)).arrayBuffer());
const huella = t => { let h = 5381; for (let i = 0; i < t.length; i++) h = (h * 33 ^ t.charCodeAt(i)) >>> 0; return h.toString(36) + t.length; };
export async function armarEnlace() {
  if (FUERA || !E.viajes.length) return;
  try { const j = new TextEncoder().encode(JSON.stringify({ v: E.viajes, s: E.sueltos, z: E.zona, b: E.base })); E.enlace = PAGINA + (typeof CompressionStream === 'undefined' ? '#j=' + a64(j) : '#d=' + a64(await tubo(j, new CompressionStream('deflate-raw')))); const x = document.getElementById('aGps'); if (x) x.href = E.enlace; } catch { }
}
async function abrirLote(tipo, t) {
  let u = de64(t);
  if (tipo === 'd') {
    if (typeof DecompressionStream !== 'undefined') u = await tubo(u, new DecompressionStream('deflate-raw'));
    else { await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/fflate@0.8.2/umd/index.js'; s.onload = ok; s.onerror = no; document.head.appendChild(s); }); u = window.fflate.inflateSync(u); }
  }
  return JSON.parse(new TextDecoder().decode(u));
}
// el enlace se queda en la dirección hasta la primera marca, por si pasa la página a otro navegador; después se quita, para que no comparta datos sin querer
const empezo = () => Object.keys(E.maleta).length + Object.keys(E.pend).length + Object.keys(E.servidor).length > 0;
function soltarEnlace() { if (FUERA && /^#[dj]=/.test(location.hash)) history.replaceState(history.state, '', location.pathname); }
export async function recibirEnlace(hash = location.hash) { // #d= y #j= traen los viajes; #prueba carga los inventados y #vacio los quita
  const m = hash.match(/^#(?:([dj])=(.+)|(prueba|vacio))$/); if (!m) return; const h = m[2] ? huella(m[2]) : '', limpia = () => { if (location.hash) history.replaceState(null, '', location.pathname); };
  if (m[3] === 'vacio') { await quitarPrueba(); limpia(); E.alRecibir(); return E.avisar(E.viajes.length || E.sueltos.length ? 'Quité la prueba. Tus paquetes siguen igual.' : 'Listo. Quedó vacío y preparado.'); }
  const vistos = LS.get('lotes', []); if (h && (h === LS.get('lote', '') || vistos.includes(h)) && (E.viajes.length || E.sueltos.length)) { if (empezo()) limpia(); return; } // un enlace que ya abrió: se conserva lo que ya movió
  try {
    const o = m[3] ? await traer('prueba.json') : await abrirLote(m[1], m[2]); if (!Array.isArray(o.v)) throw 0;
    const llegan = [...o.v.flatMap(paquetes), ...(o.s || [])].map(k => k.id), hay = new Set(llegan), falta = k => !est(k.id) && !hay.has(k.id);
    if (llegan.length && llegan.every(dePrueba) && todos().some(x => !dePrueba(x.k.id))) { limpia(); return E.avisar('Ya tienes cargados tus paquetes. La prueba no los toca.'); }
    await quitarPrueba(); const quedan = E.viajes.flatMap(v => v.paradas.map(p => ({ ...p, pk: p.pk.filter(falta) })).filter(p => p.pk.length)), sin = E.sueltos.filter(falta); // lo que quedó sin entregar de antes no se pierde
    E.viajes = o.v; E.sueltos = [...(o.s || []), ...sin]; if (o.b) E.base = o.b; LS.set('maxn', Math.max(0, ...E.viajes.map(v => v.n)));
    if (quedan.length) { const n = otroN(); E.viajes.push({ n, nom: 'Quedaron de antes', dia: '', km: 0, paradas: quedan.map((p, i) => ({ ...p, id: 'q' + n + '-' + i, o: i + 1 })) }); }
    unirZona(o.z); E.maleta = {}; guardarMaleta(); LS.set('viajes', E.viajes); LS.set('sueltos', E.sueltos); LS.set('base', E.base); LS.set('lote', h); if (h) LS.set('lotes', [...vistos.filter(x => x !== h), h].slice(-12)); irAViaje(null); E.deshacer = null; if (m[3] || empezo()) limpia(); E.alRecibir();
  } catch { E.avisar(m[3] ? 'No pude abrir la prueba. Revisa la señal y vuelve a intentar.' : 'Ese enlace llegó incompleto. Vuelve a abrirlo desde el chat.'); }
}

/* ---------- arranque ---------- */
export async function conectar(alDirecciones = () => { }) {
  aplicarZona();
  if (FUERA) {
    await recibirEnlace(); E.cargado = true; E.cambio(); addEventListener('hashchange', async () => { await recibirEnlace(); E.cambio(); });
    if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => { }); return;
  }
  const reloj = setTimeout(() => { E.avisar(E.cargado ? 'Sin conexión con la nube. Ves la última copia guardada en este celular.' : 'No me pude conectar todavía. Revisa la señal; esto se actualiza solo.'); E.cargado = true; E.cambio(); }, 10000);
  db = await window.claude?.use?.('db') ?? null;
  if (!db) { clearTimeout(reloj); E.cargado = true; E.cambio(); E.avisar('Abre esta página con tu sesión de Claude iniciada para ver tus viajes.'); return; }
  db.collection('viajes').onSnapshot(s => {
    if (s.metadata.fromCache && s.empty) return; clearTimeout(reloj); E.cargado = true;
    E.viajes = s.docs.map(d => clonar(d.data())).sort((a, b) => a.n - b.n); enNube = new Set(E.viajes.map(v => v.n)); aplicarZona(); LS.set('viajes', E.viajes); armarEnlace();
    if (E.actual !== null && !E.viajes.some(v => v.n === E.actual)) irAViaje(null); E.cambio();
  }, () => E.avisar('Se perdió la conexión. Cierra y vuelve a abrir la página.'));
  db.doc('meta/config').onSnapshot(s => { if (s.exists && s.data().base) { E.base = clonar(s.data().base); LS.set('base', E.base); armarEnlace(); E.cambio(); } }, () => { });
  db.collection('estado').onSnapshot(s => { if (s.metadata.fromCache && s.empty) return; E.servidor = Object.fromEntries(s.docs.map(d => [d.id, d.data()])); LS.set('estado', E.servidor); E.cambio(); }, () => { });
  db.doc('meta/sueltos').onSnapshot(s => { E.sueltos = s.exists ? clonar(s.data().l || []) : []; LS.set('sueltos', E.sueltos); armarEnlace(); E.cambio(); }, () => { });
  db.collection('zona').onSnapshot(s => { if (s.metadata.fromCache && s.empty) return; E.zona = s.docs.map(d => ({ ...d.data() })); LS.set('zona', E.zona); aplicarZona(); armarEnlace(); E.cambio(); alDirecciones(); }, () => { });
  enviar(); addEventListener('online', enviar);
}
