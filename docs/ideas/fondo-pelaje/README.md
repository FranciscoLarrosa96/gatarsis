# Idea guardada: fondo «Pelaje»

**Estado:** sin implementar. Se guardó el 24/12/2026, al elegir «El pueblo» como fondo del hero de Corazones.

Todo el fondo es pelo de gato atigrado que se arremolina alrededor del corazón. Al pasar el mouse o el dedo, el pelo se peina en esa dirección y vuelve despacio a su lugar.

## Cómo verlo

Abrí [boceto.html](boceto.html) en el navegador. Arranca en Pelaje, con el hero de ejemplo encima. La barra superior cambia la cantidad de corazones y el modo claro u oscuro. El archivo también conserva los otros bocetos («El pueblo» y «La ventana»).

## Dónde podría usarse

- Sección «Recorré el mural» de `/corazones`.
- Hero de otra campaña o de Adopciones.

## Cómo está hecho

El código está en `boceto.html`, en el bloque `// 2. Pelaje`:

- `furInit` prepara WebGL2 y los shaders. Cada hebra es una tira de triángulos instanciada.
- `furBuild` ubica las hebras, define la dirección del pelo y las rayas, y las oscurece detrás del texto.
- `fur` dibuja cada cuadro. El campo `comb` recuerda la caricia y se desvanece solo.

## Antes de llevarlo al sitio

- Pasarlo a un componente propio, como `campaign-town.component.ts`, y pausarlo fuera de pantalla.
- Agregar una imagen fija para navegadores sin WebGL2. Hoy el fondo queda vacío.
- Medir la fluidez en celulares reales y reducir la densidad de hebras si hace falta.
- Comprobar el contraste del texto en claro y oscuro.
