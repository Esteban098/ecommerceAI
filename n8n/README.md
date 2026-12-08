# Ópticas · LARCHER rápido

Workflow conectado y publicado: lX2QyjUQeZ45taHt. Webhook: ecommerce-ai-opticas-v1.

El estilo actual reserva seis archivos: portada sin caja con óptica grande y vehículos pequeños detrás, guía de lado, frente, posterior, guía de compra LARCHER con el lado del producto señalado y logo original centrado. La cantidad pertenece al estilo, no a la plataforma completa.

Una clasificación de fotos con gpt-4.1-mini, cuatro solicitudes simultáneas a gpt-image-2.5-sunburst (1024×1024, quality low), selección de la quinta imagen entre tres guías de compra prearmadas (derecho, izquierdo y ambos) y del logo original, y carga de seis PNG. El generador no tiene reintentos automáticos. La sexta imagen copia exactamente el logo suministrado en 2.png.

Se requieren frente real, posterior real y vehículo(s). El lado se lee del título o descripción. Derecho del vehículo es izquierda del observador en una vista frontal. El esquema se dibuja por código para evitar inversiones del generador; el logo pequeño de `2 2.png` se recorta para eliminar el margen gris y se coloca abajo a la derecha en guía, frente y posterior, y en la cabecera izquierda de la guía de compra. La portada no lleva caja, textos añadidos ni logo. La última imagen conserva el logo original centrado sobre blanco.

## Validación

La revisión de portada y logos pasó la ejecución de composición 1126884 con respuestas anteriores reutilizadas, sin llamadas pagas. Se publicó el workflow y se actualizaron los briefs del estilo. No se completó una nueva prueba de generación: el catálogo estaba vacío y el producto de prueba anterior ya no existía. Las cifras siguientes corresponden al diseño anterior.

### Diseño anterior

La ejecución 1126253 completó seis archivos y callback en 29,737 segundos. Se verificó la descarga de producción, seis PNG y logo idéntico al original. La composición de marca se corrigió sin IA adicional mediante ejecución 1126334; el ZIP final se volvió a verificar. La última prueba simulada con respuestas reales reutilizadas fue 1126453 y pasó sin nuevas llamadas pagas.

Consumo OpenAI calculado con usage y tarifas estándar: imágenes de la publicación USD 0,115354; análisis USD 0,0012784; publicación USD 0,1166324. Muestra inicial más conjunto: USD 0,1500646, dentro del límite de USD 2 autorizado para esta ronda. Son cálculos de consumo, no una factura ni un límite global aplicado a la cuenta.

## Seguridad y diagnóstico

Tokens exclusivos por tarea y URLs firmadas. Las referencias entre nodos usan rama y ejecución explícitas; los errores se notifican al backend y cierran la publicación. Se conserva un punto de diagnóstico con solo etapa y hora, protegido por el token de tarea. Las rutas temporales de preparación y reparación se retiraron de Supabase. El guardado de ejecuciones manuales se volvió a desactivar. El workflow auxiliar de composición se archivó.

workflow.json es la exportación vigente; workflow-legacy.ts conserva la fuente antigua. Revisar las imágenes antes de publicar en un canal de venta.

## Guía de compra LARCHER

La quinta imagen adapta la referencia del usuario con logo original y blanco, negro y amarillo. Incluye tres pasos de revisión, diagrama desde arriba y variante según el lado del producto. No agrega llamadas IA. Assets en `n8n/assets/`; regeneración con `node n8n/build-side-guide.mjs` (usa sharp, dependencia transitiva de Next). Pruebas de composición 1127075 y 1127085 correctas.

## Borrador local: compatibilidad bilateral

El criterio de lado está en `product-side.mjs`; se incrusta en análisis, planificación y selección de guía mediante `node n8n/sync-product-side.mjs`. Acepta frases como «sirve para los dos lados» sin exigir que figuren las palabras derecha e izquierda. Usa la guía Ambos y añade esa compatibilidad a la guía generada, manteniendo una sola pieza real. No se publicó este cambio en el workflow remoto. Prueba local sin API paga: `tests/product-side.test.ts`.
