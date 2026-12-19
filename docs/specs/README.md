# Especificaciones de Gatarsis

Las funcionalidades que involucran a ambos repositorios se documentan en `gatarsisBack/specs/`.

| Funcionalidad | Fuente canónica |
| --- | --- |
| Campañas solidarias | `specs/solidarity-campaigns/README.md` en [gatarsisBack](https://github.com/FranciscoLarrosa96/gatarsisBack/tree/main/specs/solidarity-campaigns) |

En un entorno con ambos checkouts, abrí esa ruta directamente en el backend. El [plan canónico](https://github.com/FranciscoLarrosa96/gatarsisBack/blob/main/specs/solidarity-campaigns/plan.md#revisión-de-fase-5) documenta el arranque integrado de Angular con Nest aislado. Con esos servicios activos, abrí [el mural](http://localhost:4200/corazones) o [el panel administrativo](http://localhost:4200/admin/campana). La entrega DEC-008 añade `npm run deploy:campaign` para Pages. Coordinar con el backend que contiene `CAMPAIGN_MP_SHARED` y seguir la sección de reversión de `specs/solidarity-campaigns/release.md` antes de publicar. Los enlaces remotos a la documentación estarán disponibles cuando se publique allí.
