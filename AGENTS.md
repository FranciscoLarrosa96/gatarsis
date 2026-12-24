# Gatarsis

## Stack y puntos de entrada

- SPA web de Rescatados Tandil. `angular.json` define el proyecto `rescatadosTandil`, con arranque en `src/main.ts` mediante `bootstrapApplication`. `src/app/app.config.ts` registra el Router y HttpClient con el interceptor admin. Los recursos estáticos están en `public/` y los estilos globales en `src/styles.css`.
- `package-lock.json` fija Angular 22.1.1 (core), Angular CLI/build 22.1.3, TypeScript 6.0.3 (target ES2022), Tailwind CSS 4.3.3 vía PostCSS, RxJS 7.8.2, Vitest 4.1.10 y jsdom 28.1.0. `package.json` declara npm 11.12.1. Angular exige Node `^22.22.3 || ^24.15.0 || >=26.0.0` según el lockfile. En el entorno inspeccionado se observaron Node 24.16.0 y npm 11.13.0.
- `src/app/app.routes.ts` carga las páginas públicas de inicio, casos, transparencia, adopciones, tienda, carrito, rifa y retornos de pago. `src/app/admin/admin.routes.ts` define el login y el panel protegido (catálogo, stock, pedidos, pagos, rifas, adopciones y auditoría). `/sortear` y `/sortear/:raffleId` también usan `adminGuard`.
- `src/app/features` reúne las páginas institucionales. `adoptions`, `shop`, `raffle` y `admin` tienen servicios y modelos propios en `core/` dentro de cada dominio. Reutilizá `src/app/core` y `src/app/shared` para servicios, utilidades y componentes comunes. La tienda activa, la rifa, las adopciones y el panel consumen una API externa. El código del servidor y la base de datos quedan fuera de este repositorio.

## Convenciones y validación local

- Seguí los componentes standalone, la carga diferida de rutas y los patrones de estado existentes. Usá UTF-8, dos espacios, comillas simples en TypeScript y las reglas de `.prettierrc` para plantillas Angular. Mantené el texto de interfaz en español rioplatense y reutilizá los formateadores de ARS y fechas. Los campos `*InCents` son centavos enteros.
- Con dependencias instaladas, `npm start` sirve la SPA en `http://localhost:4200/`. Las bases de API del frontend apuntan a servicios externos aun al ejecutar en localhost. Para validar flujos con API, interceptá las solicitudes y simulá también errores y retornos de pago.
- `npm test -- --watch=false` ejecuta las pruebas unitarias en una pasada. Agregá `--include <ruta-del-spec>` para acotar el control. El target usa `@angular/build:unit-test` con Vitest. Los `*.spec.ts` conviven con las fuentes y los tests HTTP usan `HttpTestingController`.
- Para tipos, usá `npm exec --offline -- tsc --noEmit -p tsconfig.app.json` y `npm exec --offline -- tsc --noEmit -p tsconfig.spec.json`. Para compilar en configuración local de desarrollo, usá `npm run build -- --configuration development`. `npm run build` usa por defecto el perfil optimizado, con presupuestos de bundle de 500 kB/1 MB y de estilos por componente de 8 kB/16 kB (aviso/error). Ese perfil puede solicitar fuentes remotas para incrustarlas.
- `angular.json` no define targets de lint ni E2E. Playwright está declarado como dependencia de desarrollo, sin configuración E2E versionada. Los scripts de publicación quedan fuera de la validación local.

## Reglas del dominio

- **Rescates y donaciones.** Registrá cada caso con slug estable y estado de `RescueCase` en `src/app/data/cases/` y agregalo a `src/app/data/rescue-cases.data.ts`. Las fotos AVIF van en `public/images/cases/<slug>/`. Centralizá monto y fecha de deuda en `src/app/core/config/donation.config.ts`. Omití o marcá como faltantes los datos, fotos o cifras que carezcan de respaldo. La tienda activa toma el catálogo de la API. Los archivos locales de merch y preventa tienen configuración propia.
- **Adopciones.** La vida principalmente en interior es una preferencia. El acceso seguro a patios, balcones u otros espacios protegidos para evitar escapes y accidentes es compatible con la adopción. Conservá la responsabilidad adulta, castración, vacunación, estudios de VIF y ViLeF, seguimiento durante el primer año y compromiso de cuidado de por vida. Las protecciones deben estar instaladas antes de la entrega. Las fuentes vigentes son `adoption-conditions.ts` y `adoption-questionnaire.ts` dentro de `src/app/adoptions/`.
- **Solicitud preadoptiva.** Se abre al elegir un gato disponible y tiene seis pasos, preguntas condicionales, tres aceptaciones obligatorias y revisión antes del envío. Conservá la versión de condiciones (`2026-12`) y el mismo `submissionId` al reintentar una solicitud idéntica. Si el gato deja de estar disponible, refrescá el listado y preservá las respuestas generales. El admin debe seguir mostrando solicitudes anteriores y nuevas. Las marcas del cuestionario orientan la revisión humana.
- **Ventas, pagos y rifas.** Usá el stock disponible por variante, que contempla reservas. Un ajuste de inventario debe respetar el stock reservado y la entrega de tienda es por retiro. En la venta manual exigí pago recibido y usá `paymentSource` para distinguir su origen. Conservá los retornos separados de Mercado Pago para tienda y rifa. Consultá la API para confirmar pagos, reservas y resultados de sorteos. Para reembolsar, el panel exige motivo y la confirmación literal `REEMBOLSAR`. La API es la autoridad sobre importes, stock, pagos e idempotencia. `FRONTEND_MANUAL_SALES.md` documenta el contrato del cliente, con integración de servidor pendiente de verificación según ese documento.

## Identidad visual

- **Sitio público.** Tono cálido de rescate animal, lila/violeta, modo claro suave y modo oscuro profundo. Los tokens vigentes viven en `src/styles.css`. Usá Bricolage Grotesque para títulos y Manrope para texto, con las fuentes declaradas en `src/index.html`. Priorizá las historias de rescate y conservá el foco visible, la adaptación móvil y la preferencia de movimiento reducido. Para trabajos guiados por una referencia visual, consultá `.agents/skills/visual-parity/SKILL.md`.
- **Panel.** Mantené el lenguaje de ficha clínica de `DESIGN.md`, con superficies papel y tinta, pestañas, estados legibles y sellos para confirmaciones. Usá Zilla Slab en títulos e IBM Plex Mono en cifras e identificadores. El CSS activo de login y shell comparte `src/app/admin/shared/admin-tokens.css`, con acento fucsia y variantes clara, oscura y de sistema. Tomá la paleta del CSS vigente, ya que `DESIGN.md` registra una dirección anterior con acento verde.

## Seguridad y privacidad

- Conservá los tokens de acceso y refresh del admin en memoria de la pestaña. Mantené las rutas operativas bajo el guard y el encabezado de autorización acotado a las solicitudes de la API admin que lo requieren.
- Tratá los contactos, respuestas, detalles del hogar y material de seguimiento de adopciones como privados. Reservá la lectura de solicitudes al panel protegido y excluí estos datos de persistencia del navegador, registros, capturas y fixtures. El carrito y el contexto de checkout de tienda usan almacenamiento local. La rifa conserva su contexto de checkout en almacenamiento de sesión. Mantené esos contextos limitados a lo necesario para sus flujos.
- Los contratos y salvaguardas del cliente se comprueban en servicios, modelos y pruebas del repositorio. La retención de solicitudes y los controles efectivos del servicio desplegado quedan sin verificar con estas fuentes.

## Spec-Driven Development

- Antes de implementar una funcionalidad, consultá su especificación y documentación técnica, verificá `implementation-status.md` y revisá las tareas pendientes en `tasks.md`. Si falta una especificación, documentá el alcance y los criterios de aceptación con el nivel de detalle que requiera el cambio.
- Registrá las decisiones arquitectónicas y de negocio relevantes en `decisions.md`. Cuando cambien los requisitos, actualizá la especificación, los criterios afectados y el contrato aplicable junto con el cambio.
- Mantené sincronizados el contrato de API, los DTO del backend, los tipos y adaptadores del frontend y sus pruebas. Para cambios coordinados, enlazá la revisión del otro repositorio y anotá el orden de entrega si importa. Conservá compatibilidad durante el despliegue o acordá una transición antes de cambiar el contrato.
- Marcá una tarea como completada solo tras implementarla y verificarla. Una funcionalidad se considera terminada al cumplir sus criterios de aceptación y registrar la evidencia.
- Al cerrar cada fase, actualizá los documentos afectados, `tasks.md` e `implementation-status.md`. Dejá implementaciones, verificaciones, pendientes, decisiones abiertas y el próximo paso en el repositorio para que otro agente pueda continuar desde ahí.

### Registro obligatorio de cada pase a producción

- En cada pase a PROD de Gatarsis, incluso si cambia un solo repositorio, actualizá el [CHANGELOG.md central del backend](https://github.com/FranciscoLarrosa96/gatarsisBack/blob/main/specs/solidarity-campaigns/CHANGELOG.md) como parte de la entrega, sin esperar un pedido adicional.
- Antes de publicar, identificá las revisiones activas y prepará el rollback. Después, verificá los commits efectivamente desplegados y registrá ambos bajo la misma versión. Indicá qué componente cambió, las revisiones anteriores y los pasos concretos para revertir y validar el resultado.
- Guardá el registro en `main` de `gatarsisBack` y comprobá que esté disponible antes de dar por cerrada la entrega. Si falta acceso, dejá la entrada preparada e informá el pendiente. El commit que solo guarda el registro forma parte de esa misma entrega.

### Documentación compartida

Las especificaciones que cruzan frontend y backend se mantienen en `specs/<funcionalidad>/` del repositorio `gatarsisBack`. Usá el [índice de especificaciones](docs/specs/README.md) para ubicar la fuente canónica. Actualizala desde el checkout backend cuando un cambio del frontend afecte requisitos, tareas, estado o contratos. Si solo tenés acceso al frontend, registrá la coordinación pendiente junto con el cambio y evitá introducir contratos divergentes.
