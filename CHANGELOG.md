# Changelog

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
