# Galería de casos

Foto principal y visor ampliado en /casos/:slug. Mantener los datos, las miniaturas y PhotoSwipe.

- AC-1. Arrastrar horizontalmente, pulsar las flechas o navegar con el teclado cambia la foto en bucle y actualiza el contador. El desplazamiento vertical de la página sigue disponible.
- AC-2. La transición LiquidDrag dura 850 ms con las flechas, sigue el gesto y vuelve al origen si se cancela. Conserva el encuadre y el texto alternativo.
- AC-3. Un clic sin arrastre abre la foto seleccionada en PhotoSwipe. Las miniaturas abren sus respectivas imágenes.
- AC-4. Sin WebGL2 o con movimiento reducido se puede navegar sin animación. Con una sola imagen se omiten las flechas.

- AC-5. En el visor de Casos, aplicar una transición líquida suave con flechas, teclado y arrastre horizontal sin recortar la fotografía. Conservar zoom, cierre, contador y controles nativos. Sin texturas disponibles, WebGL2 o con movimiento reducido, delegar en PhotoSwipe. Los demás visores conservan su funcionamiento.
