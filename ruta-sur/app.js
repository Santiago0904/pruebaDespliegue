// Pantallas y toques. Los datos y las reglas están en datos.js; aquí solo se dibuja y se responde.
import { icono } from './iconos.js?v=7';
import { mapaViaje, croquis } from './mapa.js?v=7';
import {
  E, LS, FUERA, CAMARA, PAGINA, MOTIVOS, OTRAVEZ, PORLEER, NADA, est, paquetes, faltan, abierto, elegir, porLlevar, buscarParada, todos, otroViaje, irAViaje,
  cargarMapa, marcar, guardarMaleta, noCabe, deshacer, gruposDuda, opciones, aproximado, paradaDe, ubicar, dejarAhi, repasar, cerrarViaje,
  calcular, minutos, alMinuto, enZona, aplicarZona, guardarZona, ubicacion, ponerPuerta, ponerSalida, quitarSalida, unirZona, conectar, recibirEnlace, esPrueba,
} from './datos.js?v=7';
const { Guia, Plan, Fotos } = window;
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const plural = (n, u, v) => n + ' ' + (n === 1 ? u : v), juntos = l => l.length > 1 ? l.slice(0, -1).join(', ') + ' y ' + l[l.length - 1] : String(l[0] ?? '');
const ext = 'target="_blank" rel="noopener"', dig = u => esc(u || '????');
const quieto = matchMedia('(prefers-reduced-motion: reduce)');

let tab = 'ruta', abierta = null, motivoDe = null, lejos = false, verHechas = false; // pantalla Ruta
let capa = '', ordenM = 'maleta', duda = { ab: null, txt: {}, sel: null }; // maleta y direcciones por revisar
let filtro = 'pendientes', ordenP = LS.get('ordenP', 'digitos'), modo = LS.get('modo', 'two-wheeler'); // Paquetes y navegación
let hallado = null, ultima = [], fotos = [], listas = null, seguro = false, guia = null, mensaje = '', mapa = null, mapaDe = '';

/* ---------- piezas ---------- */
const boton = (a, txt, { ic = '', cl = '', id = '', v = '', mas = '' } = {}) => `<button class="btn ${cl}" data-a="${a}"${id ? ` data-id="${esc(id)}"` : ''}${v !== '' ? ` data-v="${esc(v)}"` : ''} ${mas}>${ic ? icono(ic) : ''}<span>${txt}</span></button>`;
const nota = (t, cl = '') => `<p class="nota ${cl}">${t}</p>`;
const segmento = (a, ops, val, rot) => `<div class="seg" role="group" aria-label="${rot}">${ops.map(([v, t]) => `<button data-a="${a}" data-v="${v}" aria-pressed="${v === val}">${t}</button>`).join('')}</div>`;
const codigo = c => `<span class="cod">${esc(c)}</span>`;
const whats = (t, txt) => { const n = t.replace(/\D/g, ''); return `<a class="btn lleno" href="https://wa.me/${n.length === 10 ? '57' + n : n}?text=${encodeURIComponent(txt)}" ${ext}>Escribir por WhatsApp al ${esc(t)}</a>`; };
const PREC = { exacta: 'Casa exacta', cercana: 'A pocos pasos', cuadra: 'Misma cuadra', manzana: 'La manzana', sector: 'El sector', barrio: 'El barrio', conjunto: 'Conjunto', nombre: 'Por nombre' };
const precision = r => r.tipo === 'manzana' && !r.casa ? 'Solo la manzana' : PREC[r.prec];
const pasada = k => k.int && k.int.length ? 'Ya pasaste ' + new Date(k.int[k.int.length - 1].h).toLocaleString('es-CO', { weekday: 'long', hour: 'numeric', minute: '2-digit' }) + ': ' + k.int[k.int.length - 1].m.replace(/^Intento de entrega, /, '').toLowerCase() : '';

/* ---------- navegar con otra app ---------- */
const co = p => p.lat.toFixed(5) + '%2C' + p.lng.toFixed(5);
const gmaps = p => p.lat ? `https://www.google.com/maps/dir/?api=1&destination=${co(p)}&travelmode=${modo}&dir_action=navigate` : 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(p.nom + ' ' + (p.dir || '') + ' Armenia Quindío');
const waze = p => p.lat ? `https://waze.com/ul?ll=${co(p)}&navigate=yes` : 'https://waze.com/ul?navigate=yes&q=' + encodeURIComponent(p.nom + ' Armenia Quindío');
const enRuta = l => { const d = l[l.length - 1], w = l.slice(0, -1).map(co).join('%7C'); return `https://www.google.com/maps/dir/?api=1&destination=${co(d)}${w ? '&waypoints=' + w : ''}&travelmode=${modo}&dir_action=navigate`; };
function omaps(p, nombre) { // enlace corto de Organic Maps
  const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', M = 2 ** 30 - 1, la = Math.round((p.lat + 90) / 180 * M), lo = Math.floor((p.lng + 180) / 360 * (M + 1) + .5);
  let s = A[58]; for (let i = 0, k = 27; i < 9; i++, k -= 3) { const a = la >> k & 7, b = lo >> k & 7; s += A[(a >> 2 & 1) << 5 | (b >> 2 & 1) << 4 | (a >> 1 & 1) << 3 | (b >> 1 & 1) << 2 | (a & 1) << 1 | b & 1]; }
  return 'https://omaps.app/' + s + '/' + encodeURIComponent((nombre || 'Entrega').replace(/ /g, '_'));
}
const otrasApps = (p, n) => `<div class="tres"><a class="btn" href="${gmaps(p)}" ${ext}>Google Maps</a><a class="btn" href="${waze(p)}" ${ext}>Waze</a>${p.lat ? `<a class="btn" href="${omaps(p, n)}" ${ext}>Organic Maps</a>` : ''}</div>`;

/* ---------- movimiento: lo que cambia de lugar se desliza, no salta ---------- */
function deslizar(raiz, pintar) {
  if (quieto.matches || !raiz.animate) return pintar();
  const antes = new Map($$('[data-k]', raiz).map(n => [n.dataset.k, n.getBoundingClientRect().top])); pintar(); if (!antes.size) return;
  for (const n of $$('[data-k]', raiz)) {
    const a = antes.get(n.dataset.k), b = n.getBoundingClientRect().top;
    if (a === undefined) n.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220 });
    else if (Math.abs(a - b) > 1 && Math.min(a, b) < innerHeight * 1.4) n.animate([{ transform: `translateY(${a - b}px)` }, { transform: 'none' }], { duration: 280, easing: 'cubic-bezier(.2,.8,.2,1)' });
  }
}
function contar(n, hasta) { // el número corre hasta el nuevo valor
  const de = +n.dataset.n || 0; n.dataset.n = hasta; if (de === hasta || quieto.matches || Math.abs(hasta - de) > 60) { n.textContent = hasta; return; }
  const t0 = performance.now(), paso = t => { if (+n.dataset.n !== hasta) return; const f = Math.min(1, (t - t0) / 380); n.textContent = Math.round(de + (hasta - de) * f); if (f < 1) requestAnimationFrame(paso); }; requestAnimationFrame(paso);
}

/* ---------- encabezado ---------- */
function pintarAlto() {
  const t = todos(), ok = t.filter(x => est(x.k.id)?.e === 'ok').length, v = E.viajes.length ? elegir() : null, c = $('#viajes');
  contar($('#nHechos'), ok); $('#nTotal').textContent = t.length ? `de ${t.length} ${t.length === 1 ? 'entregado' : 'entregados'}` : E.cargado ? 'paquetes cargados' : 'Cargando tus paquetes'; $('#avance').style.width = (t.length ? 100 * ok / t.length : 0) + '%';
  c.hidden = tab !== 'ruta' || !E.viajes.length; if (c.children.length !== E.viajes.length) c.innerHTML = E.viajes.map(() => '<button data-a="viaje"><span class="solo-lector">Viaje</span><b></b><span></span><i></i></button>').join('');
  E.viajes.forEach((x, i) => { const n = c.children[i], l = paquetes(x), d = l.filter(k => est(k.id)).length, fin = d === l.length; n.dataset.v = x.n; n.setAttribute('aria-pressed', x === v); n.firstChild.textContent = fin ? 'Terminado,' : 'Viaje'; n.style.setProperty('--h', l.length ? d / l.length : 0); const h = fin ? icono('si') : esc(x.n); if (n.children[1].innerHTML !== h) n.children[1].innerHTML = h; n.children[2].textContent = fin ? 'Viaje ' + x.n : d ? d + ' de ' + l.length : l.length + ' paq.'; });
}

/* ---------- Ruta ---------- */
function filaPaq(k, sola) {
  const e = est(k.id), n = fotosDe(k.id).length, c = e ? (e.e === 'ok' ? 'si' : 'mal') : '';
  return `<div class="fpaq"><button class="paq ${c}" data-a="paq" data-id="${esc(k.id)}" aria-pressed="${!!e && e.e === 'ok'}"><span class="marca">${icono(c === 'mal' ? 'x' : 'si')}</span><span class="num">${dig(k.u)}</span><span class="quien"><span>${esc(k.nom)}</span>${k.uni ? `<em>${esc(k.uni)}</em>` : ''}${k.cob ? `<em>Cobrar ${esc(k.cob)}</em>` : ''}${pasada(k) ? `<em>${esc(pasada(k))}</em>` : ''}${e && e.e !== 'ok' ? `<em class="rojo">${e.e === 'conf' ? 'Por confirmar' : esc(e.m)}</em>` : ''}</span></button>${CAMARA && (n || (e ? e.e === 'ok' : !sola)) ? `<button class="btn" data-a="${n ? 'verfotos' : 'foto'}" data-id="${esc(k.id)}">${n ? 'Ver foto' : 'Foto'}</button>` : ''}</div>`;
}
const listaMotivos = (id, a = 'motivo', no = 'nomotivo') => `<div class="motivos"><h2>¿Qué pasó?</h2>${MOTIVOS.map((m, i) => boton(a, esc(m), { cl: 'lleno', id, v: i })).join('')}${boton(no, 'Volver', { cl: 'texto' })}</div>`;
function dentro(p) { // lo que se ve al abrir una parada
  const f = faltan(p), ok = !f.length, tel = [...new Set(f.filter(k => k.tel).map(k => k.tel))];
  return `<div class="par-dentro">${p.duda && !ok ? nota(`<b>Punto aproximado.</b> ${esc(p.duda)}`, 'cuidado') : ''}${p.nota ? nota(esc(p.nota)) : ''}${p.zn ? nota(`<b>Tu nota:</b> ${esc(p.zn)}`) : ''}${croquis(p, lejos)}
${FUERA && !ok ? boton('guiar', 'Guíame a esta parada', { ic: 'navega', cl: 'lleno', id: p.id }) : ''}
<div>${p.pk.map(k => filaPaq(k, p.pk.length === 1)).join('')}</div>
${ok ? '' : motivoDe === p.id ? listaMotivos(p.id) : CAMARA ? `<div class="pila">${boton('fototodo', f.length > 1 ? 'Una foto para los ' + f.length : 'Tomar foto y entregar', { ic: 'camara', cl: 'primario', id: p.id })}<div class="dos">${boton('todo', (f.length > 1 ? 'Entregados' : 'Entregado') + ' sin foto', { id: p.id })}${boton('nopude', 'No se pudo', { id: p.id })}</div></div>` : `<div class="pila">${boton('todo', f.length > 1 ? 'Entregué los ' + f.length : 'Entregado', { ic: 'si', cl: 'primario', id: p.id })}${boton('nopude', 'No se pudo entregar', { cl: 'lleno', id: p.id })}</div>`}
${tel.map(t => whats(t, 'Hola, buenas. Soy el repartidor y tengo un paquete para usted. ¿Se encuentra en casa para recibirlo?')).join('')}
<div class="pila"><p class="tenue chico">Abrir esta dirección en otra app</p>${otrasApps(p, p.nom)}</div>
<div class="${FUERA ? 'dos' : ''}">${FUERA ? boton('puerta', 'La puerta es aquí', { ic: 'puerta', cl: 'texto', id: p.id }) : ''}${boton('nota', p.zn ? 'Cambiar nota' : 'Agregar nota', { ic: 'nota', cl: 'texto', id: p.id })}</div></div>`;
}
function fila(p, { sig, abre, pri, ult }) {
  const f = faltan(p), ok = !f.length, mal = ok && p.pk.some(k => est(k.id).e === 'no'), h = !ok && E.calc && E.calc.por[p.id], [a, b] = hora2(h), us = (ok ? p.pk : f).map(k => k.u);
  return `<li class="parada ${ok ? (mal ? 'lista falla' : 'lista') : ''} ${sig ? 'sig' : ''} ${abre ? 'abierta' : ''} ${pri ? 'primera' : ''} ${ult ? 'ultima' : ''}" id="p-${esc(p.id)}" data-k="${esc(p.id)}"><button class="par-cab" data-a="abrir" data-id="${esc(p.id)}" aria-expanded="${!!abre}"><span class="nodo">${ok ? icono(mal ? 'x' : 'si') : esc(p.o)}</span><span class="par-txt"><b>${esc(p.nom)}</b>${p.dir && p.dir !== p.nom ? `<small>${esc(p.dir.replace(/^Barrio /, ''))}</small>` : ''}<span class="digs num">${us.slice(0, 5).map(u => `<span>${dig(u)}</span>`).join('')}${us.length > 5 ? `<span class="tenue">y ${us.length - 5} más</span>` : ''}</span></span><span class="par-hora" data-h="${esc(p.id)}">${h ? `${a}<small>${b}</small>` : ''}</span></button><div class="par-mas"><div>${abre ? dentro(p) : ''}</div></div></li>`;
}
const hora2 = t => { const m = t ? Plan.hora(t, 5).match(/^([\d:]+)\s*(.*)$/) : null; return m ? [esc(m[1]), esc(m[2])] : ['', '']; }; // Safari y Chrome separan distinto «a. m.»

function pintarRuta() {
  const v = E.viajes.length ? elegir() : null, nada = !v; $('#mapaC').hidden = nada; $('#vRuta').classList.toggle('conruta', !nada);
  if (nada) { $('#paradas').innerHTML = ''; $('#resumen').innerHTML = !E.cargado ? '<p class="tenue">Cargando tus viajes…</p>' : E.sueltos.length ? avisoDudas() : `<div class="vacio">${icono('ruta')}<h1>Aquí van a salir tus viajes</h1><p>${FUERA ? 'Abre esta página con el enlace que te da Claude en el chat. Tus viajes quedan guardados en este celular.' : 'Manda las fotos de las etiquetas en el chat. Cuando las lea, los viajes aparecen solos aquí.'}</p>${FUERA ? boton('prueba', 'Probar con 20 paquetes', { ic: 'juega', cl: 'primario' }) : ''}${boton('tab', 'Buscar una dirección', { ic: 'lupa', v: 'direccion', cl: 'lleno' })}</div>`; return; }
  const pen = v.paradas.filter(p => faltan(p).length), sig = pen[0], ab = abierta === null ? '' : abierta, hechas = v.paradas.filter(p => !faltan(p).length), nq = paquetes(v).length, km = v.km ? ', ' + String(v.km).replace('.', ',') + ' km' : '';
  $('#resumen').innerHTML = `<div><h1>${esc(v.nom)}</h1><p class="datos">${v.dia ? esc(v.dia) + '. ' : ''}${plural(nq, 'paquete', 'paquetes')} en ${plural(v.paradas.length, 'parada', 'paradas')}${km}</p></div>${v.nota ? nota(esc(v.nota)) : ''}${avisoDudas()}${acciones(v, pen)}${FUERA && esPrueba(v) ? boton('vacio', 'Borrar la prueba', { cl: 'texto' }) : ''}`;
  const L = [...(verHechas ? hechas : []), ...pen], con = pen.filter(p => p.lat), tr = []; for (let i = 0; i < con.length; i += 9) tr.push(con.slice(i, i + 9));
  deslizar($('#paradas'), () => {
    $('#paradas').innerHTML = `${hechas.length && pen.length ? `<div class="hechas"><button data-a="verhechas" aria-expanded="${verHechas}">${icono('si')}<span>${plural(hechas.length, 'parada lista', 'paradas listas')}</span>${icono(verHechas ? 'x' : 'abre')}</button></div>` : ''}<ol class="linea">${(pen.length ? L : v.paradas).map((p, i, l) => fila(p, { sig: p === sig, abre: p.id === ab, pri: !i, ult: i === l.length - 1 })).join('')}</ol>${tr.length ? `<div class="masdos"><p class="tenue chico">Si prefieres otra app</p>${tr.map(t => `<a class="btn lleno" href="${enRuta(t)}" ${ext}>Paradas ${t[0].o} a ${t[t.length - 1].o} en Google Maps</a>`).join('')}</div>` : ''}`;
  });
  pintarMapa(v); clearTimeout(relojC); relojC = setTimeout(calcular, 60);
}
let relojC = 0;
function acciones(v, pen) { // una sola acción principal, según en qué va el viaje
  if (!pen.length) { const o = otroViaje(v); return o ? boton('viaje', 'Seguir con el viaje ' + o.n, { ic: 'entra', cl: 'primario', v: o.n }) : nota(gruposDuda().length ? 'Viaje terminado. Solo quedan las direcciones por revisar.' : 'Viaje terminado. No queda ningún paquete por entregar.'); }
  const l = porLlevar(v), ya = l.filter(x => E.maleta[x.k.id]).length, lista = ya === l.length, sigue = pen.length < v.paradas.length;
  const ir = (cl, t) => FUERA ? boton('guiar', t, { ic: 'navega', cl }) : `<a class="btn ${cl}" id="aGps" href="${esc(E.enlace || PAGINA)}" ${ext}>${icono('navega')}<span>Abrir en Safari con GPS</span></a>`;
  const empacar = cl => boton('empacar', lista ? 'Ver la maleta' : ya ? `Seguir empacando, van ${ya} de ${l.length}` : 'Empacar ' + plural(l.length, 'paquete', 'paquetes'), { ic: 'maleta', cl });
  return `<div class="pila">${lista || sigue ? ir('primario', sigue ? 'Seguir la ruta' : 'Empezar la ruta') + empacar('lleno') : empacar('primario') + ir('lleno', 'Empezar la ruta')}</div>`;
}
function avisoDudas() {
  const g = gruposDuda(), n = g.reduce((t, x) => t + x.l.length, 0), f = g.filter(x => !x.p).reduce((t, x) => t + x.l.length, 0); if (!n) return '';
  return `<button class="previene" data-a="dudas"><span class="rombo"><span>?</span></span><span><b>${n === 1 ? '1 dirección dudosa' : n + ' direcciones dudosas'}</b>${f ? (f === n ? (n === 1 ? 'No está' : 'No están') : f === 1 ? '1 no está' : f + ' no están') + ' en ningún viaje todavía' : 'Revísalas antes de salir'}</span>${icono('entra')}</button>`;
}
function pintarMapa(v, animar) { // la ruta se traza cuando cambias de viaje; si no, solo se actualiza
  if (!E.red) return; $('#mapaC').classList.remove('carga'); if (!mapa) mapa = mapaViaje($('#mapaV'), { alCambiar: zoomMapa, alTocar: tocarMapa }); const nuevo = mapaDe !== v.n; mapaDe = v.n;
  const pinta = () => mapa.pintar(v, animar ?? nuevo); if (document.fonts && document.fonts.status !== 'loaded') document.fonts.ready.then(() => mapa.pintar(elegir(), false)); pinta();
}
function zoomMapa({ suelto, tope }) { // qué botones sirven según el acercamiento
  $('#mapaC').classList.toggle('suelto', suelto); if (!suelto && document.activeElement === $('#bTodo')) $('#bAcerca').focus({ preventScroll: true });
  $('#bTodo').hidden = !suelto; $('#bAleja').setAttribute('aria-disabled', !suelto); $('#bAcerca').setAttribute('aria-disabled', tope);
}
function tocarMapa(id) {
  const p = buscarParada(id); if (p && !faltan(p).length && !verHechas) { verHechas = true; pintarRuta(); } if (abierta !== id) abrirParada(id);
  $('#p-' + CSS.escape(id))?.scrollIntoView({ block: 'start', behavior: quieto.matches ? 'auto' : 'smooth' });
}
function abrirParada(id) { // se abre y se cierra en su sitio
  const n = $('#p-' + CSS.escape(id)); if (!n) return; const ya = n.classList.contains('abierta');
  $$('.parada.abierta').forEach(o => { o.classList.remove('abierta'); $('.par-cab', o).setAttribute('aria-expanded', false); setTimeout(() => { if (!o.classList.contains('abierta')) $('.par-mas>div', o).innerHTML = ''; }, 260); });
  motivoDe = null; abierta = ya ? null : id; if (ya) return; $('.par-mas>div', n).innerHTML = dentro(buscarParada(id)); n.offsetHeight; n.classList.add('abierta'); $('.par-cab', n).setAttribute('aria-expanded', true);
}
const repintarParada = id => { const n = $('#p-' + CSS.escape(id)); if (n && n.classList.contains('abierta')) $('.par-mas>div', n).innerHTML = dentro(buscarParada(id)); };

/* ---------- horas ---------- */
const cualDia = t => { const d = Math.round((alMinuto(t, 0) - alMinuto(Date.now(), 0)) / 864e5); return d === 0 ? 'Hoy' : d === 1 ? 'Mañana' : 'El ' + new Date(t).toLocaleDateString('es-CO', { weekday: 'long' }); };
const porDia = () => { const m = new Map(); (E.calc && E.calc.dias || []).forEach(x => { const d = cualDia(x.fin); if (!m.has(d)) m.set(d, []); m.get(d).push(x); }); return [...m]; };
const textoSale = () => { const c = E.calc; return !c || !c.fin || c.n !== (elegir() || {}).n ? '' : 'Terminas ' + Plan.hora(c.fin, 5); };
function textoDia() {
  const g = porDia(); if (!g.length) return 'Calculando las horas…'; const [d, l] = g[g.length - 1], hoy = g[0][1].map(x => x.n);
  return (g.length > 1 && g[0][0] === 'Hoy' ? 'Hoy alcanzas ' + (hoy.length > 1 ? 'los viajes ' : 'el viaje ') + juntos(hoy) + '. ' : '') + d + ' terminas ' + (E.calc.dias.length > 1 ? 'todo ' : '') + 'hacia las ' + Plan.hora(l[l.length - 1].fin, 5);
}
const tablaDia = () => porDia().map(([d, l]) => `<div class="dia"><h3>${d}</h3><ul>${l.map(x => `<li><span>Viaje ${x.n}</span><span>${esc(Plan.hora(x.ini, 5))}</span><span>${esc(Plan.hora(x.fin, 5))}</span></li>`).join('')}</ul></div>`).join('');
const horario = () => `<div class="dos"><label class="campo" for="jIni">Salgo a las<input class="ent" type="time" id="jIni" value="${esc(E.jornada.ini)}"></label><label class="campo" for="jFin">Trabajo hasta las<input class="ent" type="time" id="jFin" value="${esc(E.jornada.fin)}"></label></div>`;
function ponerHoras() {
  if (tab === 'ruta') { const t = textoSale(); $('#bDia').hidden = !t; $('#sale').textContent = t; $$('#paradas [data-h]').forEach(n => { const [a, b] = hora2(E.calc && E.calc.por[n.dataset.h]), h = a ? `${a}<small>${b}</small>` : ''; if (n.innerHTML !== h) n.innerHTML = h; }); }
  if ($('#diaT')) { $('#diaR').textContent = textoDia(); $('#diaT').innerHTML = tablaDia(); }
}
function abrirDia() { abrirHoja(`${cabezaHoja('Tu día')}<p id="diaR">${esc(textoDia())}</p><div id="diaT" class="pila">${tablaDia()}</div>${horario()}<p class="tenue chico">Cuenta 15 minutos para empacar entre viajes, sin almuerzo. ${E.plan && E.plan.medidas() >= 5 ? 'Va según tus últimas ' + E.plan.medidas() + ' entregas.' : 'Es un cálculo inicial: se ajusta solo con tus primeras entregas.'}</p>`); }

/* ---------- pantallas que entran por la derecha ---------- */
const quietoFondo = si => $$('.alto,main,.pie').forEach(n => { n.inert = si; }); // lo de atrás no recibe toques ni lector de pantalla
let volverA = null, propio = false; // propio: el paso atrás lo dio la página, no el dedo
const atras1 = () => { if (FUERA && history.state?.rs) { propio = true; history.back(); } };
function abrirCapa(n) { if (!capa) { volverA = document.activeElement; if (FUERA && !history.state?.rs) history.pushState({ rs: 1 }, ''); } capa = n; pintarCapa(); $('#capa').classList.add('si'); $('#capa').inert = false; quietoFondo(true); document.body.classList.add('fijo'); $('#capa h1')?.focus({ preventScroll: true }); }
function cerrarCapa(atras) { if (!capa) return; capa = ''; $('#capa').classList.remove('si'); $('#capa').inert = true; quietoFondo(false); document.body.classList.remove('fijo'); if (!atras) atras1(); setTimeout(() => { if (!capa) $('#capa').innerHTML = ''; }, 260); volverA?.isConnected && volverA.focus({ preventScroll: true }); pintar(); }
function marco(t, cuerpo, pie) { // conserva lo desplazado al repintar
  const c = $('#capa'), y = $('.capa-cuerpo', c)?.scrollTop || 0; c.innerHTML = `<div class="capa-alto"><button class="redondo" data-a="volver" aria-label="Volver">${icono('atras')}</button><h1 tabindex="-1">${t}</h1></div><div class="capa-cuerpo"><div>${cuerpo}</div></div><div class="capa-pie">${pie}</div>`; $('.capa-cuerpo', c).scrollTop = y;
}
function pintarCapa() { if (capa === 'maleta') pintarMaleta(); else if (capa === 'dudas') pintarDudas(); }

function filaMaleta({ k, p }, v, suelta) {
  const si = !!E.maleta[k.id];
  return `<div class="fpaq" data-k="${esc(k.id)}"><button class="paq ${si ? 'si' : ''}" data-a="meter" data-id="${esc(k.id)}" aria-pressed="${si}"><span class="marca">${icono('si')}</span><span class="num">${dig(k.u)}</span><span class="quien"><span>${esc(k.nom)}</span><em>${suelta ? esc(v.n + '-' + p.o + ', ' + p.nom) : esc(k.uni || '')}</em></span></button><button class="btn" data-a="nocabe" data-id="${esc(k.id)}" ${si ? 'hidden' : ''}>No cabe</button></div>`;
}
function pintarMaleta() {
  const v = elegir(), l = v ? porLlevar(v) : []; if (!l.length) return cerrarCapa(); const pen = v.paradas.filter(p => faltan(p).length);
  const cuerpo = ordenM === 'digitos' ? [...l].sort((a, b) => String(a.k.u).localeCompare(String(b.k.u))).map(x => filaMaleta(x, v, true)).join('')
    : [...pen].reverse().map((p, i) => `<section class="grupo"><button class="grupo-cab" data-a="metertodos" data-id="${esc(p.id)}"><span class="nodo">${esc(p.o)}</span><span>${esc(p.nom)}<small>${i === 0 ? 'Va al fondo: es lo último que entregas' : i === pen.length - 1 ? 'Va encima: es lo primero que entregas' : plural(faltan(p).length, 'paquete', 'paquetes')}</small></span></button>${faltan(p).map(k => filaMaleta({ k, p }, v)).join('')}</section>`).join('');
  deslizar($('#capa'), () => marco('Maleta del viaje ' + esc(v.n), `${segmento('ordenm', [['maleta', 'Como se empaca'], ['digitos', 'Por dígitos']], ordenM, 'Orden de la lista')}<p class="tenue chico" style="margin-top:12px">${ordenM === 'maleta' ? 'Mételos de arriba hacia abajo. Toca el nombre de la parada para marcarlos todos.' : 'Para encontrarlos en el montón.'}</p>${cuerpo}`, '<p><span id="mTxt"></span><span id="mFalta" class="tenue"></span></p><div class="barra" aria-hidden="true"><i id="mBar"></i></div><div id="mBtn"></div>')); cuentaMaleta();
}
function cuentaMaleta() {
  const l = porLlevar(elegir()), ya = l.filter(x => E.maleta[x.k.id]).length, n = l.length, todo = ya === n; $('#mTxt').textContent = todo ? 'Maleta lista' : `${ya} de ${n} en la maleta`; $('#mFalta').textContent = todo ? '' : n - ya === 1 ? 'Falta 1' : 'Faltan ' + (n - ya); $('#mBar').style.width = 100 * ya / n + '%';
  $('#mBtn').innerHTML = FUERA ? boton('guiar', 'Empezar la ruta', { ic: 'navega', cl: todo ? 'primario' : 'lleno' }) : boton('volver', todo ? 'Volver al viaje' : 'Volver al viaje', { cl: todo ? 'primario' : 'lleno' });
}
function meter(ids, si) { // marca en su sitio, sin repintar la lista
  for (const id of ids) { if (si) E.maleta[id] = 1; else delete E.maleta[id]; const b = $(`#capa .paq[data-id="${CSS.escape(id)}"]`); if (b) { b.classList.toggle('si', si); b.setAttribute('aria-pressed', si); $('.marca', b).classList.toggle('nuevo', si); b.nextElementSibling.hidden = si; } } guardarMaleta(); E.deshacer = null; pintarRecado(); cuentaMaleta();
}

function resDuda(x) {
  if (!E.B) return '<p class="tenue">Abriendo el mapa del sur…</p>'; const t = duda.txt[x.c] ?? x.txt, l = opciones(t), r = duda.sel != null ? l[duda.sel] : null;
  if (r) return `<div class="pila"><div><b style="font:600 20px/1.2 var(--titulo)">${esc(r.titulo)}</b><p class="tenue">${esc(r.lugar)}</p></div>${croquis({ lat: r.lat, lng: r.lng, nom: r.titulo, casa: r.tipo === 'casa' ? r.casa : '' }, lejos)}${aproximado(r) ? nota(`<b>Punto aproximado.</b> ${aproximado(r)}`, 'cuidado') : ''}${boton('usar', 'Usar esta dirección', { ic: 'si', cl: 'primario', id: x.c })}${boton('dudano', 'Ver las otras', { cl: 'texto' })}</div>`;
  return l.length ? l.map((y, i) => `<button class="res" data-a="dudasel" data-v="${i}"><span><b>${esc(y.titulo)}</b><small>${esc(y.lugar)}</small></span><span class="pr">${precision(y)}</span></button>`).join('') : `<p class="tenue">${String(t).trim() ? 'No la encontré así. Prueba con el barrio y la manzana, o con la calle.' : 'Escribe lo que sepas: barrio, manzana, calle o conjunto.'}</p>`;
}
function pintarDudas() {
  const g = gruposDuda(), ab = duda.ab === '' ? '' : g.some(x => x.c === duda.ab) ? duda.ab : g.length ? g[0].c : '';
  const caso = x => {
    const si = x.c === ab, tel = [...new Set(x.l.map(k => k.tel).filter(Boolean))];
    return `<article class="caso" data-k="${esc(x.c)}"><button class="caso-cab" data-a="dudaab" data-id="${esc(x.c)}" aria-expanded="${si}"><span class="rombo"><span>?</span></span><span><b class="num">${x.l.map(k => dig(k.u)).join(' ')}</b><small>${esc(x.l[0].nom)}. ${esc(x.duda)}</small></span><span class="tenue">${x.v ? 'Viaje ' + x.v.n : 'Sin viaje'}</span></button>${si ? `<div class="par-dentro">${nota(`La etiqueta dice: <b>${esc(x.txt || 'nada que se pueda leer')}</b>`)}${x.p && duda.sel == null ? `<p>Por ahora la guía te lleva aquí:</p>${croquis(x.p, lejos)}${boton('dudaok', 'Está bien ahí', { ic: 'si', cl: 'lleno', id: x.c })}` : ''}<label class="campo" for="qdu">Escríbela completa o elige una<input class="ent" id="qdu" data-id="${esc(x.c)}" type="search" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search" value="${esc(duda.txt[x.c] ?? x.txt)}"></label><div id="rdu">${resDuda(x)}</div>${tel.map(t => whats(t, 'Hola, buenas. Soy el repartidor y tengo un paquete para usted, pero en la etiqueta la dirección está incompleta. ¿Me la confirma con barrio, manzana y casa, por favor?')).join('')}</div>` : ''}</article>`;
  };
  deslizar($('#capa'), () => marco('Direcciones por revisar', g.length ? `<p style="margin-bottom:14px">Arréglalas antes de salir. Cada una entra sola al viaje que le queda más cerca.</p>${g.map(caso).join('')}` : `<div class="vacio">${icono('si')}<h1>Todas están claras</h1><p>Ya puedes empacar.</p></div>`, boton('volver', g.length ? 'Volver al viaje' : 'Listo', { cl: g.length ? 'lleno' : 'primario' })));
}

/* ---------- Paquetes ---------- */
function pintarPaquetes() {
  const q = $('#q4').value.replace(/\D/g, ''), t = todos(), con = f => t.filter(x => f === 'todos' || (f === 'pendientes' ? !est(x.k.id) : est(x.k.id)?.e === f)), n = f => con(f).length; if (!n(filtro)) filtro = 'pendientes';
  $('#filtros').innerHTML = q || !t.length ? '' : segmento('filtro', [['pendientes', `Faltan <b>${n('pendientes')}</b>`], ['no', `No se pudo <b>${n('no')}</b>`], ...(n('conf') ? [['conf', `Confirmar <b>${n('conf')}</b>`]] : []), ['todos', 'Todos']], filtro, 'Filtrar');
  const rep = {}; t.forEach(x => rep[x.k.u] = (rep[x.k.u] || 0) + 1); const hayF = t.some(x => x.k.f);
  const l = (q ? t.filter(x => String(x.k.u || '').includes(q) || String(x.k.guia || '').includes(q)) : con(filtro)).sort((a, b) => ordenP === 'foto' && !q ? (a.k.f || 1e6) - (b.k.f || 1e6) : String(a.k.u).localeCompare(String(b.k.u)));
  const unaFila = x => { const e = est(x.k.id), s = x.v === NADA; return `<button class="fila" data-a="${s ? 'dudas' : 'irpaq'}" data-v="${x.v.n}" data-id="${esc(x.p.id)}"><span class="num">${dig(x.k.u)}</span><span class="quien">${esc(x.k.nom)}<small>${esc(x.p.nom)}${x.k.uni ? ', ' + esc(x.k.uni) : ''}${rep[x.k.u] > 1 ? `. <b>Ojo: hay ${rep[x.k.u]} con estos dígitos</b>` : ''}${e?.m ? '. ' + esc(e.m) : ''}${fotosDe(x.k.id).length ? '. Con foto' : ''}</small></span><span class="lado">${s ? '<span class="rombo"><span>?</span></span>' : codigo(x.v.n + '-' + x.p.o)}${e ? `<small class="${e.e === 'ok' ? '' : 'rojo'}">${{ ok: 'Entregado', no: 'No se pudo', conf: 'Por confirmar' }[e.e]}</small>` : ''}</span></button>`; };
  $('#paqs').innerHTML = (q ? '' : bloqueFotos()) + (!q && hayF ? `<div class="orden"><p class="tenue chico">Escribe el código en cada paquete.</p>${boton('ordenp', ordenP === 'foto' ? 'Como tomé las fotos' : 'Por dígitos', { ic: 'orden', cl: 'texto', v: ordenP === 'foto' ? 'digitos' : 'foto' })}</div>` : '')
    + (!q && filtro === 'no' && l.length ? `<div style="margin:12px 0">${boton('otravez', l.length === 1 ? 'Volver a intentar este paquete' : 'Volver a intentar estos ' + l.length, { ic: 'repite', cl: 'primario' })}</div>` : '')
    + (l.length ? l.map(unaFila).join('') : `<div class="vacio">${icono('paquete')}<p>${t.length ? (q ? `Ningún paquete termina en ${esc(q)}. Revisa los dígitos antes de las letras del final.` : 'No hay paquetes en esta lista.') : 'Todavía no hay paquetes cargados.'}</p></div>`);
}

/* ---------- Direcciones ---------- */
function pintarDir() {
  const q = $('#qd').value.trim(), c = $('#hallazgos'); pintarMemoria(q.length > 2);
  if (q.length < 3) { hallado = null; c.innerHTML = `<div class="ejemplos">${['Santa Rita mz 3 casa 7', 'cra 19 # 50-13', 'conjunto Cavanna'].map(t => boton('ejemplo', t, { v: t })).join('')}</div>`; return; }
  if (!E.B) { c.innerHTML = '<p class="tenue">Abriendo el mapa del sur…</p>'; cargarMapa().then(pintarDir).catch(() => { c.innerHTML = nota('No pude abrir el mapa. Revisa la señal y vuelve a escribir.', 'cuidado'); }); return; }
  ultima = E.B.buscar(q, 7).res; const h = hallado != null ? ultima[hallado] : null;
  if (!h) { c.innerHTML = ultima.length ? ultima.map((x, i) => `<button class="res" data-a="hallar" data-v="${i}"><span><b>${esc(x.titulo)}</b><small>${esc(x.lugar)}</small></span><span class="pr">${precision(x)}</span></button>`).join('') : nota('No la encontré. Escribe el barrio y la manzana, por ejemplo «Santa Rita mz 3 casa 7».'); return; }
  const z = h.lat ? enZona(h) : null, p = { lat: z && z.lat || h.lat, lng: z && z.lng || h.lng, nom: h.titulo, dir: h.lugar, casa: h.tipo === 'casa' ? h.casa : '' };
  c.innerHTML = `<div class="pila"><div><h2 class="grande">${esc(h.titulo)}</h2><p class="tenue">${esc(h.lugar)}</p></div>${z ? nota(`${z.nota ? '<b>Tu nota:</b> ' + esc(z.nota) + (z.lat ? '. ' : '') : ''}${z.lat ? 'Punto corregido por ti.' : ''}`) : ''}${croquis(p, lejos)}${!(z && z.lat) && aproximado(h) ? nota(`<b>Punto aproximado.</b> ${aproximado(h)}`, 'cuidado') : ''}<a class="btn primario" href="${gmaps(p)}" ${ext}>${icono('navega')}<span>Ir con Google Maps</span></a><div class="dos"><a class="btn" href="${waze(p)}" ${ext}>Waze</a>${p.lat ? `<a class="btn" href="${omaps(p, h.titulo + ' ' + h.lugar)}" ${ext}>Organic Maps</a>` : ''}</div><div class="dos">${h.lat ? boton('notadir', z && z.nota ? 'Cambiar nota' : 'Agregar nota', { ic: 'nota', cl: 'texto' }) : ''}${ultima.length > 1 ? boton('otras', 'Otros resultados', { cl: 'texto' }) : ''}</div></div>`;
}
function pintarMemoria(oculta) {
  $('#memoria').innerHTML = oculta ? '' : `<h2>Tu memoria de la zona</h2><p class="tenue" style="margin-top:4px">${E.zona.length ? 'Vuelve a salir sola cada vez que lleves algo a estas direcciones.' : 'Lo que anotes al entregar, como por dónde es la portería, y las puertas que corrijas quedan aquí. La próxima vez salen solas.'}</p>${[...E.zona].sort((a, b) => a.nom.localeCompare(b.nom, 'es', { numeric: true })).map(z => `<div class="mem"><span><b>${esc(z.nom)}</b><small>${esc([z.nota, z.lat ? 'Punto corregido por ti' : ''].filter(Boolean).join('. '))}</small></span>${boton('memoria', 'Cambiar', { id: z.id })}</div>`).join('')}`;
}

/* ---------- hojas y avisos ---------- */
const hoja = $('#hoja'); let alCerrar = null, notaDe = null;
const cabezaHoja = t => `<div class="hoja-alto"><h2 id="hojaT" tabindex="-1" autofocus>${t}</h2><button class="redondo" data-a="cierrahoja" aria-label="Cerrar">${icono('x')}</button></div>`;
function abrirHoja(h, cl = '') { const abre = !hoja.open; hoja.className = 'hoja ' + cl; hoja.innerHTML = h; if (abre) hoja.showModal ? hoja.showModal() : hoja.setAttribute('open', ''); }
function cerrarHoja() { $$('img', hoja).forEach(i => URL.revokeObjectURL(i.src)); if (hoja.open) hoja.close ? hoja.close() : hoja.removeAttribute('open'); hoja.innerHTML = ''; seguro = false; }
function finHoja() { const f = alCerrar; alCerrar = notaDe = null; cerrarHoja(); if (f) f(); else { pintar(); if (tab === 'direccion') pintarDir(); } }
function pedirNota(p, listo) {
  notaDe = p; alCerrar = listo || null; const z = enZona(p);
  abrirHoja(`${cabezaHoja(esc(p.nom)).replace(' autofocus', '')}<label class="campo" for="tnota">Lo que te sirva para la próxima<textarea autofocus class="ent" id="tnota" maxlength="240" placeholder="La portería es por la otra calle">${esc(z && z.nota || '')}</textarea></label>${boton('guardanota', 'Guardar nota', { ic: 'si', cl: 'primario' })}${z ? `<div class="${z.lat ? 'dos' : ''}">${z.lat ? boton('olvidapunto', 'Usar el punto del mapa', { cl: 'texto' }) : ''}${boton('olvida', 'Olvidar esta dirección', { cl: 'texto' })}</div>` : ''}`, 'escribe');
}
const tema = () => LS.get('tema', 'auto');
const cuando = h => { const d = new Date(h); return (d.toDateString() === new Date().toDateString() ? 'hoy' : 'el ' + d.toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric' })) + ' a las ' + Plan.hora(+d); };
const bloqueSalida = (t = '') => `<div class="ajuste" id="ajSalida"><h3>Punto de carga</h3>${E.base ? croquis({ ...E.base, nom: 'Punto de carga' }, false) : ''}<p class="tenue chico">${E.base ? (E.base.h ? 'Guardado ' + cuando(E.base.h).replace(/\.?$/, '. ') : '') + 'Al terminar un viaje, la guía te devuelve aquí para cargar el siguiente.' : 'Se guarda solo donde empieces la ruta. Al terminar un viaje, la guía te devuelve ahí para cargar el siguiente.'}</p>${t ? `<p class="nota cuidado" role="alert">${esc(t)}</p>` : ''}<div class="${E.base ? 'dos' : 'pila'}">${boton('salidaaqui', E.base ? 'Cambiar a donde estoy' : 'Guardar donde estoy', { ic: 'mira' })}${E.base ? boton('salidaquita', 'Quitarlo') : ''}</div></div>`;
const pintarSalida = t => { const x = $('#ajSalida'); if (x) x.outerHTML = bloqueSalida(t); };
function abrirAjustes() {
  if (FUERA && E.base && !E.B) cargarMapa().then(() => pintarSalida()).catch(() => { });
  abrirHoja(`${cabezaHoja('Ajustes')}<div class="ajuste"><h3>Apariencia</h3>${segmento('tema', [['auto', 'Automática'], ['claro', 'Clara'], ['oscuro', 'Oscura']], tema(), 'Apariencia')}</div><div class="ajuste"><h3>Vehículo para Google Maps</h3>${segmento('modo', [['two-wheeler', 'Moto'], ['driving', 'Carro']], modo, 'Vehículo')}</div><div class="ajuste"><h3>Mi horario</h3>${horario()}</div>${FUERA ? `${bloqueSalida()}<div class="ajuste"><h3>Memoria de la zona</h3><p class="tenue chico">Está solo en este celular. Guarda una copia si vas a cambiar de teléfono o a borrar el historial.</p><div class="dos">${boton('copia', 'Guardar copia', { ic: 'comparte' })}${boton('traer', 'Traer copia')}</div></div>` : ''}`);
}
function pintarRecado() {
  const c = $('#recado'), d = E.deshacer, clave = d ? d.t + d.c : mensaje; if (c.dataset.c === clave) return; c.dataset.c = clave;
  c.innerHTML = !clave ? '' : `<div class="recado"><p>${esc(d ? d.t : mensaje)}${d && d.c ? ' ' + codigo(d.c) : ''}</p>${d ? '<button class="btn" data-a="deshacer">Deshacer</button>' : ''}<button class="redondo" data-a="quitarrecado" aria-label="Cerrar el aviso">${icono('x')}</button></div>`;
}
let relojM = 0; function avisar(t) { mensaje = t || ''; clearTimeout(relojM); if (t) relojM = setTimeout(() => { mensaje = ''; pintarRecado(); }, 9000); pintarRecado(); }

/* ---------- fotos de entrega ---------- */
const fotosDe = id => fotos.filter(f => f.pk.includes(id)), sinMandar = () => fotos.filter(f => !f.exp);
function tomar(ids, p, q, listo) { // la entrega queda marcada de una; la foto se termina de guardar por detrás
  const v = E.viajes.find(x => x.paradas.some(y => y.id === p.id)), ks = p.pk.filter(k => ids.includes(k.id)), quien = [...new Set(ks.map(k => k.nom).filter(Boolean))].slice(0, 5);
  Fotos.camara().then(async f => {
    if (!f) return listo(false); const h = new Date().toISOString(); listo(true); if (!q) q = await ubicacion();
    try { fotos.push(await Fotos.guardar(f, { pk: ids, u: ks.map(k => k.u || ''), cod: v ? v.n + '-' + p.o : '', nom: quien.length ? juntos(quien) : '', dir: [p.nom, ks.length === 1 ? ks[0].uni : ''].filter(Boolean).join(', '), v: v ? v.n : 0, h, ...(q ? { lat: q.lat, lng: q.lng, ac: q.ac } : {}) })); guia ? guia.refresca() : pintar(); }
    catch { const t = 'La foto del ' + ks.map(k => k.u).join(', ') + ' no se guardó. Tómala con la cámara del iPhone.'; avisar(t); if (guia) guia.avisa(t); }
  });
}
async function mandarFotos(l, fin = () => { }) {
  if (!l.length) return; const k = l.map(f => f.id).join(); let t = '';
  try {
    if (!listas || listas.k !== k) listas = { k, a: await Fotos.archivos(l) }; const files = listas.a;
    if (navigator.canShare && navigator.canShare({ files })) await navigator.share({ files });
    else for (const f of files) { const x = document.createElement('a'); x.href = URL.createObjectURL(f); x.download = f.name; x.click(); setTimeout(() => URL.revokeObjectURL(x.href), 6e4); await new Promise(r => setTimeout(r, 200)); }
    await Fotos.marcar(l); listas = null;
  } catch (e) { t = e.name === 'NotAllowedError' && listas ? 'Las fotos ya están listas. Toca otra vez para elegir a dónde van.' : e.name === 'AbortError' ? '' : 'No pude abrir las fotos para mandarlas. Vuelve a intentar.'; }
  pintar(); if (t) avisar(t); fin(t);
}
function bloqueFotos() {
  if (!CAMARA || !fotos.length) return ''; const s = sinMandar(), m = new Map(); s.forEach(f => { if (!m.has(f.v)) m.set(f.v, []); m.get(f.v).push(f); }); const ya = fotos.length - s.length;
  return `<div class="nota pila" style="margin-top:14px;padding:14px"><p>${s.length ? `<b>${plural(s.length, 'foto', 'fotos')} por guardar.</b> Por ahora están solo en esta página.` : `<b>Ya mandaste ${fotos.length === 1 ? 'la foto' : 'las ' + fotos.length + ' fotos'}.</b>`}</p>${[...m].sort((a, b) => a[0] - b[0]).map(([v, l]) => boton('mandar', `Guardar o mandar ${l.length === 1 ? 'la' : 'las ' + l.length} del viaje ${v}`, { ic: 'comparte', cl: 'primario', v })).join('')}${ya ? boton('borrafotos', seguro === true ? 'Toca otra vez para borrar ' + (ya === 1 ? '1 foto' : ya + ' fotos') : 'Borrar de aquí ' + (ya === 1 ? 'la que ya mandaste' : 'las ' + ya + ' que ya mandaste'), { cl: 'texto' }) : ''}</div>`;
}
async function verFotos(id) {
  const l = fotosDe(id), x = todos().find(y => y.k.id === id); abrirHoja(`${cabezaHoja('Foto de entrega')}<p class="tenue">Abriendo la foto…</p>`);
  try { const u = []; for (const f of l) u.push(URL.createObjectURL(await Fotos.imagen(f))); abrirHoja(`${cabezaHoja(`<span class="num">${dig(x && x.k.u)}</span> ${esc(x ? x.k.nom : '')}`)}${u.map((s, i) => `<img src="${s}" alt="Foto de entrega ${i + 1}">${boton('borrafoto', 'Borrar esta foto', { cl: 'texto', id: l[i].id })}`).join('')}${boton('foto', 'Tomar otra', { ic: 'camara', cl: 'lleno', id })}`); }
  catch { abrirHoja(`${cabezaHoja('Foto de entrega')}<p>No pude abrir la foto. Cierra y vuelve a intentar.</p>`); }
}

/* ---------- guía y simulación ---------- */
async function abrirGuia(sim, primero) {
  if (guia) return; const v = elegir(); if (!v || !abierto(v)) return;
  if (!E.red) { avisar('Abriendo el mapa…'); try { await cargarMapa(); avisar(''); } catch { avisar('No pude abrir el mapa. Revisa la señal y vuelve a tocar.'); return; } }
  if (capa) { capa = ''; $('#capa').classList.remove('si'); $('#capa').inert = true; document.body.classList.remove('fijo'); } else if (FUERA) history.pushState({ rs: 1 }, ''); // el gesto de volver no debe sacarlo de la guía
  const mem = {}, real = !sim, otro = () => otroViaje(v); aplicarZona(); quietoFondo(true); E.guiando = true; E.deshacer = null; pintarRecado();
  guia = Guia.abrir({
    icono, red: E.red, B: E.B, plan: esPrueba(v) ? { ...E.plan, llegada() { }, entrega() { } } : E.plan, // la prueba no enseña tiempos
    sim, paradas: v.paradas, primero, titulo: v.nom, motivos: MOTIVOS, base: E.base || v.ini, inicio: v.ini || E.base || v.paradas[0], sig: () => (otro() || {}).n || null,
    est: id => real ? est(id) : mem[id], marcar: (ids, e, m) => { if (real) marcar(ids, e, m); else ids.forEach(id => { if (e) mem[id] = { e, m }; else delete mem[id]; }); },
    foto: real ? (CAMARA ? tomar : null) : (ids, p, q, listo) => listo(true), // en la simulación no se abre la cámara
    puerta: real && !FUERA ? null : (p, q, listo) => listo(real ? ponerPuerta(p, q) : 'En la ruta real guarda aquí el punto exacto donde estás parado.'), nota: (p, listo) => pedirNota(p, listo), salida: real && FUERA ? q => ponerSalida(q, v) : null,
    alTerminar: () => { if (real) return cerrarViaje(v.n); const n = Object.values(mem).filter(x => x.e === 'no'); return { vuelta: n.filter(x => OTRAVEZ.has(x.m)).length, revisar: n.filter(x => PORLEER.has(x.m)).length }; },
    fotos: () => real ? sinMandar().length : 0, mandarFotos: fin => mandarFotos(sinMandar(), t => { fin(); if (t && guia) guia.avisa(t); }),
    otro: () => { const o = otro(); if (o) { irAViaje(o.n); ordenM = 'maleta'; pintar(); scrollTo(0, 0); abrirCapa('maleta'); } },
    cerrar: sigue => { const e = guia && guia.estado(); if (real && e && e.pos && e.pos.la) E.donde = { lat: e.pos.la, lng: e.pos.lo, t: Date.now() }; guia = null; E.guiando = false; abierta = null; quietoFondo(false); if (!sigue) atras1(); pintar(); }, // si sigue a la maleta, el gesto de volver ya tiene de dónde devolverse
  });
}

/* ---------- pintar ---------- */
function pintar() { pintarAlto(); if (tab === 'ruta') pintarRuta(); else if (tab === 'paquetes') pintarPaquetes(); if (capa) pintarCapa(); pintarRecado(); }
function irATab(v) {
  const cambia = tab !== v; tab = v; seguro = false; ['ruta', 'paquetes', 'direccion'].forEach((t, i) => { const s = $('#v' + t[0].toUpperCase() + t.slice(1)), b = $(['#tRuta', '#tPaq', '#tDir'][i]); s.hidden = t !== v; if (t === v) { b.setAttribute('aria-current', 'page'); $('#marcador').style.transform = `translateX(${i * 100}%)`; if (cambia) { s.classList.remove('entra'); s.offsetHeight; s.classList.add('entra'); } } else b.removeAttribute('aria-current'); });
  pintar(); if (cambia) scrollTo(0, 0); if (v === 'direccion') { pintarDir(); cargarMapa().catch(() => { }); } if (v === 'paquetes') $('#q4').focus({ preventScroll: true });
}
const aSiguiente = () => requestAnimationFrame(() => { const n = $('.parada.sig'); if (n && (n.getBoundingClientRect().top < 0 || n.getBoundingClientRect().top > innerHeight - 160)) n.scrollIntoView({ block: 'start', behavior: quieto.matches ? 'auto' : 'smooth' }); });

/* ---------- toques ---------- */
const HAZ = {
  tab: b => irATab(b.dataset.v),
  viaje: b => { irAViaje(+b.dataset.v); abierta = motivoDe = null; verHechas = false; E.deshacer = null; if (tab !== 'ruta') irATab('ruta'); else pintar(); if (scrollY > 300) scrollTo({ top: 0, behavior: 'smooth' }); },
  ajustes: abrirAjustes, dia: abrirDia, volver: () => cerrarCapa(), quitarrecado: () => { E.deshacer = null; mensaje = ''; pintarRecado(); }, deshacer,
  empacar: () => { E.deshacer = null; abrirCapa('maleta'); }, dudas: () => { E.deshacer = null; duda = { ab: null, txt: {}, sel: null }; abrirCapa('dudas'); if (!E.B) cargarMapa().then(() => capa === 'dudas' && pintarDudas()).catch(() => avisar('No pude abrir el mapa. Revisa la señal.')); },
  meter: b => meter([b.dataset.id], !E.maleta[b.dataset.id]), metertodos: b => { const l = faltan(buscarParada(b.dataset.id)).map(k => k.id); meter(l, !l.every(id => E.maleta[id])); }, nocabe: b => noCabe(b.dataset.id), ordenm: b => { ordenM = b.dataset.v; pintarMaleta(); $('.capa-cuerpo').scrollTop = 0; },
  guiar: b => {
    const v = elegir(), l = porLlevar(v), faltanM = l.filter(x => !E.maleta[x.k.id]);
    if (b.dataset.v !== 'si' && !b.dataset.id && faltanM.length && faltanM.length < l.length) return abrirHoja(`${cabezaHoja(faltanM.length === 1 ? 'Te falta 1 paquete por marcar' : 'Te faltan ' + faltanM.length + ' por marcar')}<p class="digs num" style="font-size:26px;gap:4px 16px">${faltanM.map(x => `<span>${dig(x.k.u)}</span>`).join('')}</p>${boton('guiar', 'Los llevo todos, empezar', { ic: 'navega', cl: 'primario', v: 'si' })}${boton('empacar', 'Seguir empacando', { cl: 'lleno' })}`);
    if (hoja.open) cerrarHoja(); Guia.despertar(); abrirGuia(false, b.dataset.id); // el iPhone solo deja hablar si empieza con un toque
  },
  acercar: () => mapa && mapa.acercar(2.2), alejar: () => mapa && mapa.acercar(1 / 2.2), vertodo: () => mapa && mapa.todo(),
  simular: () => { Guia.despertar(); abrirGuia(true); }, prueba: () => recibirEnlace('#prueba').then(pintar), vacio: () => recibirEnlace('#vacio').then(() => { abierta = null; pintar(); scrollTo(0, 0); }),
  abrir: b => abrirParada(b.dataset.id), verhechas: () => { verHechas = !verHechas; pintarRuta(); },
  paq: b => marcar([b.dataset.id], est(b.dataset.id) ? null : 'ok'),
  todo: b => { const l = faltan(buscarParada(b.dataset.id)).map(k => k.id); abierta = null; marcar(l, 'ok'); aSiguiente(); },
  nopude: b => { motivoDe = b.dataset.id; repintarParada(motivoDe); }, nomotivo: () => { const id = motivoDe; motivoDe = null; repintarParada(id); },
  motivo: b => { motivoDe = null; abierta = null; marcar(faltan(buscarParada(b.dataset.id)).map(k => k.id), 'no', MOTIVOS[+b.dataset.v]); aSiguiente(); },
  foto: b => { const id = b.dataset.id, x = todos().find(y => y.k.id === id); if (hoja.open) cerrarHoja(); if (x) tomar([id], x.p, null, ok => { if (ok && !est(id)) marcar([id], 'ok'); }); },
  fototodo: b => { const p = buscarParada(b.dataset.id), ids = faltan(p).map(k => k.id); tomar(ids, p, null, ok => { if (!ok) return; abierta = null; marcar(ids, 'ok'); aSiguiente(); }); },
  verfotos: b => verFotos(b.dataset.id),
  borrafoto: b => { const id = b.dataset.id; if (seguro !== id) { seguro = id; b.lastElementChild.textContent = 'Toca otra vez para borrarla'; return; } const f = fotos.filter(x => x.id === id); fotos = fotos.filter(x => x.id !== id); Fotos.borrar(f).catch(() => { }); cerrarHoja(); pintar(); },
  mandar: b => { b.setAttribute('aria-busy', true); b.lastElementChild.textContent = 'Preparando las fotos…'; mandarFotos(sinMandar().filter(f => f.v === +b.dataset.v)); },
  borrafotos: () => { if (seguro !== true) { seguro = true; return pintarPaquetes(); } seguro = false; const f = fotos.filter(x => x.exp); fotos = sinMandar(); Fotos.borrar(f).catch(() => { }); pintarPaquetes(); },
  zoom: () => { lejos = !lejos; if (capa) pintarCapa(); else if (tab === 'ruta') repintarParada(abierta); else pintarDir(); },
  dudaab: b => { duda.ab = b.getAttribute('aria-expanded') === 'true' ? '' : b.dataset.id; duda.sel = null; pintarDudas(); }, dudasel: b => { duda.sel = +b.dataset.v; pintarDudas(); }, dudano: () => { duda.sel = null; pintarDudas(); },
  dudaok: b => { duda = { ab: null, txt: {}, sel: null }; dejarAhi(b.dataset.id); }, usar: b => { const c = b.dataset.id, x = gruposDuda().find(y => y.c === c), r = x && opciones(duda.txt[c] ?? x.txt)[duda.sel]; duda = { ab: null, txt: {}, sel: null }; ubicar(c, r); $('.capa-cuerpo').scrollTop = 0; },
  otravez: () => { repasar(todos().filter(x => est(x.k.id)?.e === 'no').map(x => x.k), []); filtro = 'pendientes'; pintar(); },
  filtro: b => { filtro = b.dataset.v; pintarPaquetes(); }, ordenp: b => { ordenP = b.dataset.v; LS.set('ordenP', ordenP); pintarPaquetes(); },
  irpaq: b => { const id = b.dataset.id; irAViaje(+b.dataset.v); const p = buscarParada(id); verHechas = p && !faltan(p).length; abierta = id; motivoDe = null; irATab('ruta'); $('#p-' + CSS.escape(id))?.scrollIntoView({ block: 'start' }); },
  hallar: b => { hallado = +b.dataset.v; $('#qd').blur(); pintarDir(); }, otras: () => { hallado = null; pintarDir(); }, ejemplo: b => { $('#qd').value = b.dataset.v; hallado = null; pintarDir(); },
  puerta: b => { b.setAttribute('aria-busy', true); b.lastElementChild.textContent = 'Buscando el GPS…'; const p = buscarParada(b.dataset.id); ubicacion().then(q => { const t = ponerPuerta(p, q); pintar(); avisar(t); }); },
  nota: b => pedirNota(buscarParada(b.dataset.id)), notadir: () => { const h = ultima[hallado]; if (!h) return; const p = paradaDe(h); p.lat = h.lat; p.lng = h.lng; delete p.clat; delete p.clng; p.pk = []; pedirNota(p); }, memoria: b => { const z = E.zona.find(x => x.id === b.dataset.id); if (z) pedirNota({ nom: z.nom, dir: z.dir, lat: z.la, lng: z.lo, pk: [] }); },
  guardanota: () => { guardarZona(notaDe, { nota: $('#tnota').value.trim().replace(/\s+/g, ' ') }); finHoja(); }, olvidapunto: () => { guardarZona(notaDe, { lat: 0, lng: 0 }); finHoja(); }, olvida: () => { guardarZona(notaDe, { nota: '', lat: 0, lng: 0 }); finHoja(); }, cierrahoja: finHoja,
  tema: b => { LS.set('tema', b.dataset.v); window.ponerTema(); presionar(b); }, modo: b => { modo = b.dataset.v; LS.set('modo', modo); presionar(b); },
  salidaaqui: b => { b.setAttribute('aria-busy', true); b.lastElementChild.textContent = 'Buscando el GPS…'; ubicacion().then(q => { const t = !q ? 'Todavía no tengo tu ubicación. Revisa que Safari tenga permiso y vuelve a tocar.' : q.ac > 60 ? `El GPS está impreciso, con unos ${Math.round(q.ac)} metros de error. Sal a un lugar abierto y vuelve a tocar.` : ''; if (!t) { ponerSalida(q); E.cambio(); } pintarSalida(t); }); }, salidaquita: () => { quitarSalida(); E.cambio(); pintarSalida(); },
  copia: () => { const f = new File([JSON.stringify({ zona: E.zona })], 'memoria-zona-sur.json', { type: 'application/json' }); if (navigator.canShare && navigator.canShare({ files: [f] })) navigator.share({ files: [f] }).catch(() => { }); else { const x = document.createElement('a'); x.href = URL.createObjectURL(f); x.download = f.name; x.click(); } },
  traer: () => { const i = document.createElement('input'); i.type = 'file'; i.accept = '.json,application/json'; i.onchange = async () => { let t; try { const n = unirZona(JSON.parse(await i.files[0].text()).zona); t = n ? 'Listo: ' + plural(n, 'dirección recuperada', 'direcciones recuperadas') + '.' : 'Esa copia no trae nada nuevo.'; } catch { t = 'Ese archivo no es una copia de tu memoria.'; } finHoja(); avisar(t); }; i.click(); },
};
const presionar = b => $$('button', b.parentElement).forEach(x => x.setAttribute('aria-pressed', x === b));
document.addEventListener('click', ev => { const b = ev.target.closest('[data-a]'); if (b && HAZ[b.dataset.a]) HAZ[b.dataset.a](b); else if (ev.target === hoja) finHoja(); });
let espera = 0;
document.addEventListener('input', e => {
  if (e.target.id === 'q4') pintarPaquetes();
  if (e.target.id === 'qd') { hallado = null; clearTimeout(espera); espera = setTimeout(pintarDir, 160); }
  if (e.target.id === 'qdu') { const c = e.target.dataset.id; duda.txt[c] = e.target.value; duda.sel = null; clearTimeout(espera); espera = setTimeout(() => { const x = gruposDuda().find(y => y.c === c), r = $('#rdu'); if (x && r) r.innerHTML = resDuda(x); }, 160); }
});
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'qd') { hallado = 0; e.target.blur(); pintarDir(); } else if (e.key === 'Enter' && e.target.id === 'qdu') { e.preventDefault(); e.target.blur(); } else if (e.key === 'Escape' && capa && !hoja.open && !guia) cerrarCapa(); });
document.addEventListener('change', e => { if (e.target.id !== 'jIni' && e.target.id !== 'jFin') return; const j = { ini: $('#jIni').value || E.jornada.ini, fin: $('#jFin').value || E.jornada.fin }; if (minutos(j.fin) <= minutos(j.ini)) return; E.jornada = j; LS.set('jornada', j); calcular(); });
hoja.addEventListener('cancel', e => { e.preventDefault(); finHoja(); });
addEventListener('popstate', () => { if (propio) { propio = false; return; } if (guia) { history.pushState({ rs: 1 }, ''); guia.avisa('Para salir de la guía, toca Salir.'); } else if (capa) cerrarCapa(true); });
addEventListener('tema', () => { if (E.viajes.length) pintarMapa(elegir(), false); });
let relojT = 0, anchoV = innerWidth; addEventListener('resize', () => { if (innerWidth === anchoV) return; anchoV = innerWidth; clearTimeout(relojT); relojT = setTimeout(() => tab === 'ruta' && E.viajes.length && pintarMapa(elegir(), false), 120); });
setInterval(() => { if (!document.hidden && tab === 'ruta') calcular(); }, 6e4);

/* ---------- arranque ---------- */
$('#bAjustes').innerHTML = icono('ajustes'); $('#bAcerca').innerHTML = icono('mas'); $('#bAleja').innerHTML = icono('menos'); $('#bTodo').innerHTML = icono('encuadra') + '<span>Ver todo</span>'; $('#bSimular').innerHTML = icono('juega') + '<span>Simular</span>'; $('#bDia').innerHTML = icono('reloj') + '<span id="sale"></span>';
[['#tRuta', 'ruta', 'Ruta'], ['#tPaq', 'paquete', 'Paquetes'], ['#tDir', 'lupa', 'Direcciones']].forEach(([s, i, t]) => { $(s).innerHTML = icono(i) + `<span>${t}</span>`; });
E.cambio = pintar; E.avisar = avisar; E.horas = ponerHoras; pintar();
cargarMapa().then(() => { aplicarZona(); if (tab === 'ruta') pintarRuta(); }).catch(() => { $('#mapaC').classList.remove('carga'); avisar('No pude abrir el mapa. Revisa la señal y vuelve a abrir la página.'); });
const cargarFotos = () => { if (CAMARA) Fotos.lista().then(l => { const cambia = l.length || fotos.length; fotos = l; if (cambia) pintar(); }).catch(() => { }); }; cargarFotos(); E.alRecibir = cargarFotos;
conectar(() => { if (tab === 'direccion') pintarDir(); });
