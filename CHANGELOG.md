# Changelog

## 2026-12-08 · Preventa y talles de tienda

- El plazo máximo de disponibilidad en preventa pasó a 15 días desde la compra.
- La ficha de la remera indica que el material es algodón peinado y, antes de elegir el talle, recomienda sumar 2 cm a la medida de una remera que quede bien para contemplar el encogimiento del primer lavado y las variaciones de confección.

## 2026-12-08 · Deuda veterinaria

- Se actualizó la deuda total a $1.704.728,84. El importe se muestra con centavos en Inicio y en Dónde va tu ayuda.

## 2026-12-04 · Adopciones y tarjetas públicas

### Front

- Al elegir un michi, la vista se desplaza hasta el cuestionario y el foco pasa a su título. «Cambiar michi» regresa a la tarjeta original y restaura el foco en su botón; si ya no está disponible, vuelve al título del listado.
- El desplazamiento respeta la preferencia de movimiento reducido. Se agregaron pruebas de regresión para la selección, el retorno y el destino alternativo.
- Las tarjetas de adopciones, casos de rescate y el premio de la rifa incorporan un componente visual reflectante reutilizable, con una alternativa estática cuando WebGL2 no está disponible.
- Se renovó la presentación de las tarjetas y de la galería del premio de la rifa.

### Documentación

- Se incorporó `AGENTS.md` con la guía local del proyecto, sus reglas de negocio y las pautas de validación y privacidad.

## 2026-12-03 · Formulario preadoptivo

Entrega coordinada de Gatarsis con el identificador `adopciones-2026-12-03`. La versión de las condiciones de adopción es `2026-12`.

### Front

- La página de adopciones incorpora la presentación renovada del listado y conserva el cuestionario de seis pasos.
- El formulario se abre al elegir un michi disponible. Si el servidor informa que el michi dejó de estar disponible, el front actualiza el listado y conserva las respuestas generales.
- Se agregaron el aviso de requisitos, las preguntas condicionales, las tres aceptaciones obligatorias y la revisión previa al envío.
- El envío incluye el ID del michi y un identificador que se reutiliza al reintentar la misma solicitud.
- El panel muestra solicitudes anteriores y nuevas. Las nuevas incluyen fecha y versión de aceptación, y señalan respuestas para revisión.

### Verificación

Pasaron 270 pruebas de Angular, el chequeo de tipos y el build. El recorrido se verificó con una API y datos ficticios.

### Publicación y reversión

Esta entrega cambia el contrato de `POST /api/v1/adoptions/applications`. El front de Vercel y el back de Render forman una pareja de versiones. Para revertirla, revertí el commit de esta entrega en cada `main` y publicá ambas ramas. Las solicitudes guardadas durante la entrega quedan en PostgreSQL. El panel anterior carece de una vista compatible con ese formato.

Puntos de referencia previos a la entrega

- Front `3c245e8` en `FranciscoLarrosa96/gatarsis`.
- Back `69df2b8` en `FranciscoLarrosa96/gatarsisBack`.
