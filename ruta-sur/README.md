# Ruta sur Armenia

Guía de reparto para el sur de Armenia, Quindío. Lleva de una parada a la siguiente con mapa, giros y voz, y muestra qué paquete se entrega en cada una.

**Abrir:** https://santiago0904.github.io/pruebaDespliegue/ruta-sur/

## Cómo funciona

- Los viajes llegan dentro del enlace, después del `#`. Esa parte no se envía al servidor: queda guardada solo en el celular.
- El camino se calcula en el celular con la red de calles y respeta los sentidos de vía. Si te sales de la ruta, recalcula.
- Los dos mapas se acercan con dos dedos, con doble toque o con los botones, hasta leer el número de cada casa. Si mueves el del GPS, vuelve solo a seguirte cuando arrancas.
- La voz está pensada para ir solo con el audífono: cuenta las calles antes de cada giro, confirma que vas bien y dice de qué lado queda la casa. El modo bolsillo apaga la imagen y bloquea los toques sin cortarla.
- Antes de salir muestra las direcciones dudosas para aclararlas, y qué paquetes van en la maleta y en qué orden.
- Al entregar abre la cámara. Cada foto queda con los dígitos, el nombre, la hora y el lugar escritos debajo, y se guarda solo en el celular hasta que la mandes.
- Lo que no se pudo entregar porque no había nadie se vuelve un viaje nuevo, ya ordenado.
- Dice a qué hora llegas a cada parada y a qué hora terminas, y se ajusta con tus tiempos reales.
- Recuerda la puerta exacta y las notas de cada dirección para la próxima vez.
- Después de abrirla una vez, sigue funcionando sin señal de datos.

Para probarla sin paquetes: https://santiago0904.github.io/pruebaDespliegue/ruta-sur/#prueba carga 20 inventados y `#vacio` los quita. La prueba no toca los viajes de verdad y se borra sola cuando llegan.

Este repositorio no contiene datos de clientes.

## Diseño

El sistema visual es la señalización vial: **verde guía, amarillo previene, rojo no entregado**. El panel de giro es una señal informativa y las direcciones dudosas llevan el rombo de prevención. El viaje es una línea y cada parada, una estación.

- Colores, medidas y tiempos están como variables al comienzo de `estilo.css`, con su versión clara y oscura.
- Letra Barlow en tres anchos, para que quepan los nombres largos de barrio, manzana y casa.
- Todo lo que se toca mide al menos 44 px. El contraste cumple WCAG AA en los dos temas.
- Las animaciones responden a lo que haces y se apagan si el celular pide menos movimiento.

## Archivos

| Archivo | Qué es |
| --- | --- |
| `index.html` | Esqueleto de la página |
| `estilo.css` | Sistema visual: letra, colores, componentes, pantallas y movimiento |
| `app.js` | Pantallas y toques |
| `datos.js` | Estado, guardado y reglas de reparto; no dibuja nada |
| `mapa.js` | Mapa del viaje y croquis de la manzana |
| `plano.js` | Lo que comparten los dos mapas: calles, nombres y gestos |
| `iconos.js` | Iconos |
| `guia.js` | Guía: cálculo del camino, instrucciones, voz y GPS |
| `plan.js` | Horas de llegada, ritmo de entrega y orden de las paradas |
| `fotos.js` | Fotos de entrega: cámara, datos escritos y copia en el celular |
| `buscador.js` | Interpreta direcciones como «La Fachada mz 10 casa 5» |
| `direcciones.json` | Direcciones y coordenadas del sur de la ciudad |
| `red.json` | Red de calles |
| `prueba.json` | Paquetes inventados para la prueba |
| `sw.js` | Copia para usarla sin señal |

## Fuentes

- Direcciones: [Geovisor Catastral de Armenia](https://apps.nazcacatastro.com/public/63001/), Alcaldía de Armenia.
- Calles y nombres: © colaboradores de [OpenStreetMap](https://www.openstreetmap.org/copyright), licencia ODbL.
- Letra: [Barlow](https://github.com/jpt/barlow), licencia SIL Open Font.
