// Fotos de entrega: se toman desde la página, se les escribe el dato debajo y quedan guardadas solo en este celular.
(function (raiz) {
  let bd = null, inp = null;
  function abrir() { // dos cajones: los datos de cada foto y, aparte, la imagen
    return bd || (bd = new Promise((ok, no) => {
      const r = indexedDB.open('rutasur-fotos', 1);
      r.onupgradeneeded = () => { r.result.createObjectStore('datos', { keyPath: 'id' }); r.result.createObjectStore('imagen'); };
      r.onsuccess = () => { r.result.onclose = () => { bd = null; }; r.result.onversionchange = () => { r.result.close(); bd = null; }; ok(r.result); };
      r.onerror = () => no(r.error); r.onblocked = () => no(new Error('bloqueada'));
    }).catch(e => { bd = null; throw e; }));
  }
  async function usar(modo, f, otra = true) {
    try {
      const d = await abrir();
      return await new Promise((ok, no) => { const t = d.transaction(['datos', 'imagen'], modo), q = f(t.objectStore('datos'), t.objectStore('imagen')); t.oncomplete = () => ok(q && q.result); t.onerror = t.onabort = () => no(t.error || new Error('no guardó')); });
    } catch (e) { bd = null; if (otra) return usar(modo, f, false); throw e; } // el iPhone a veces suelta la conexión al volver de la cámara
  }

  function camara() { // hay que llamarla dentro del toque; devuelve la foto o null si cancela
    if (!inp) { inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*'; inp.id = 'camara'; inp.tabIndex = -1; inp.setAttribute('capture', 'environment'); inp.setAttribute('aria-hidden', 'true'); inp.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;opacity:0;pointer-events:none'; document.body.appendChild(inp); }
    inp.value = '';
    return new Promise(ok => { inp.onchange = () => ok(inp.files[0] || null); inp.oncancel = () => ok(null); inp.click(); });
  }

  const cuando = h => new Date(h).toLocaleString('es-CO', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
  async function sellar(archivo, d) { // achica la foto y le agrega una franja con los datos, sin tapar nada
    const url = URL.createObjectURL(archivo), im = new Image();
    try {
      await new Promise((ok, no) => { im.onload = ok; im.onerror = () => no(new Error('no abrió')); im.src = url; });
      const k = Math.min(1, 1600 / Math.max(im.naturalWidth, im.naturalHeight)), w = Math.round(im.naturalWidth * k), h = Math.round(im.naturalHeight * k), u = Math.max(15, w / 34);
      const c = document.createElement('canvas'), x = c.getContext('2d'), F = '"Helvetica Neue",Arial,sans-serif';
      const parte = (t, f) => { x.font = f; const o = []; let l = ''; for (const p of String(t).split(' ')) { const n = l ? l + ' ' + p : p; if (l && x.measureText(n).width > w - u * 1.6) { o.push(l); l = p; } else l = n; } if (l) o.push(l); return o; };
      const G = `700 ${Math.round(u * 1.5)}px ${F}`, N = `400 ${Math.round(u)}px ${F}`;
      const renglones = [...parte(d.u.map(z => z || '????').join('  '), G).map(t => [t, G, u * 1.85]), ...[d.nom, d.dir, cuando(d.h) + (d.lat ? '  ·  ' + d.lat.toFixed(5) + ', ' + d.lng.toFixed(5) + (d.ac ? ' (±' + Math.round(d.ac) + ' m)' : '') : '')].filter(Boolean).flatMap(t => parte(t, N)).map(t => [t, N, u * 1.35])];
      const alto = Math.ceil(renglones.reduce((t, r) => t + r[2], 0) + u * 1.2);
      c.width = w; c.height = h + alto; x.drawImage(im, 0, 0, w, h); x.fillStyle = '#0b1020'; x.fillRect(0, h, w, alto); x.fillStyle = '#fff'; x.textBaseline = 'top';
      let y = h + u * .75; for (const [t, f, l] of renglones) { x.font = f; x.fillText(t, u * .8, y); y += l; }
      const b = await new Promise(r => c.toBlob(r, 'image/jpeg', .82)); c.width = c.height = 0; if (!b) throw new Error('sin imagen'); return b;
    } finally { URL.revokeObjectURL(url); }
  }
  const limpio = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9-]+/g, '_');
  function nombre(d) { const t = new Date(d.h), z = n => String(n).padStart(2, '0'); return limpio((d.cod ? d.cod + '_' : '') + (d.u.length > 4 ? d.u.slice(0, 4).join('-') + '-y-mas' : d.u.map(x => x || 'sin').join('-')) + '_' + t.getFullYear() + '-' + z(t.getMonth() + 1) + '-' + z(t.getDate()) + '_' + z(t.getHours()) + z(t.getMinutes())) + '.jpg'; }

  async function guardar(archivo, d) { // d: {pk:[ids], u:[dígitos], cod, nom, dir, v, h, lat, lng, ac}
    let b = archivo; try { b = await sellar(archivo, d); } catch { } // si no se puede escribir encima, queda la original
    const f = { ...d, id: d.h + '-' + Math.random().toString(36).slice(2, 7), kb: Math.round(b.size / 1024), tipo: b.type || 'image/jpeg', exp: null }, datos = await b.arrayBuffer();
    await usar('readwrite', (a, i) => { a.put(f); i.put(datos, f.id); }); try { navigator.storage?.persist?.(); } catch { } return f;
  }
  const lista = () => usar('readonly', a => a.getAll());
  const imagen = async f => new Blob([await usar('readonly', (a, i) => i.get(f.id))], { type: f.tipo });
  const archivos = async l => { const o = []; for (const f of l) o.push(new File([await imagen(f)], nombre(f), { type: f.tipo })); return o; };
  const marcar = l => usar('readwrite', a => { const h = new Date().toISOString(); l.forEach(f => { f.exp = h; a.put(f); }); });
  const borrar = l => usar('readwrite', (a, i) => { l.forEach(f => { a.delete(f.id); i.delete(f.id); }); });
  raiz.Fotos = { camara, guardar, lista, imagen, archivos, marcar, borrar, nombre };
})(window);
