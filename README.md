# eCommerce AI

Plataforma de stock, productos e imágenes. A partir de esa base, Studio AI permite crear publicaciones según un estilo configurado y sus flujos de n8n. La plataforma no impone cinco imágenes por publicación.

Stack: Node 22+, Next.js, React, TypeScript y Supabase. Proyecto Supabase `vzcqtjiuwamjidqymvlt`.

## Ejecutar

```sh
npm install
npm run dev
```

Abrir http://localhost:3000. `.env.local` ya tiene la URL y la clave pública; no sobrescribirlo. Para otro entorno, copiar `.env.example` y completar `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` y `APP_URL`. El nombre heredado `ANON_KEY` acepta la clave moderna `sb_publishable_...`. Las credenciales administrativas permanecen dentro de Supabase.

La cuenta `larcher@ecommerce.com` está creada y confirmada. La contraseña no se guarda en el repositorio.

## Estilos de publicación

El catálogo está en `publication_styles`. Cada estilo tiene nombre, descripción, categoría opcional y `workflow_routes`, una lista de uno o varios flujos con su plan de salida:

```json
[
  {
    "id": "detalle",
    "workflow": "opticas",
    "webhook": "https://n8n.example.com/webhook/mi-flujo",
    "outputs": [
      {"slot": "principal", "brief": "Instrucción para la imagen principal"},
      {"slot": "posterior", "brief": "Instrucción para una vista posterior real"}
    ]
  }
]
```

`image_count` y `workflow_count` se calculan automáticamente desde esa configuración. La cantidad puede variar por estilo: 1, 3, 5, 10, 20 u otra dentro del límite operativo de 100 imágenes y 10 flujos por publicación. No se cambia la lógica de la plataforma para cambiar el número de imágenes.

Actualmente solo está habilitado **Ópticas**, con seis archivos y el [workflow conectado](https://linux.rapitools.com.ar/workflow/lX2QyjUQeZ45taHt). La antigua etiqueta «Mercado Libre» se reemplazó por «Ópticas»: un canal de venta no es lo mismo que un estilo de generación. Para añadir estilos o conectar más flujos, un administrador configura esta tabla; los nombres visibles se pueden personalizar desde Perfil.

Los usuarios autenticados solo pueden leer los metadatos del estilo. Los destinos de n8n y los planes se administran desde el backend; no se aceptan URLs de flujos arbitrarias enviadas por el navegador. Todos los estilos activos están disponibles para cualquier categoría o sin categoría. La categoría solo organiza el inventario; la generación sigue los requisitos de referencias y contenido del flujo elegido.

## Ejecución

1. La web envía el producto y `styleId` a su backend Node.
2. `ecommerce-control` valida el usuario, la propiedad del producto, el estilo y sus fotos originales. Prepara un plan con nombres de archivo únicos por publicación.
3. `reserve_publication` reserva una publicación raíz en `generation_jobs` y una tarea en `generation_tasks` por flujo. Guarda una copia del nombre del estilo, de la cantidad esperada y de cada plan, de modo que futuros cambios de configuración no modifiquen el historial.
4. Cada flujo recibe su propia tarea y un token aleatorio exclusivo. El endpoint `?action=context` verifica el token y entrega el contexto una sola vez. El contexto contiene `product`, `style`, `count`, `images` y `outputs` (rutas, URLs firmadas y brief de cada imagen).
5. El flujo genera el plan recibido, sube cada PNG a su URL firmada y llama a `?action=callback` con su ID de tarea y token. El estilo Ópticas actual define seis salidas; otros estilos pueden definir su propio plan.
6. Cada callback valida los archivos de su tarea. La publicación solo termina cuando todos sus flujos terminan; si alguno falla, se conserva el resultado parcial y se informa el error. Los callbacks repetidos no duplican imágenes.

El contexto privilegiado de Postgres solo es ejecutable por `service_role`. Las solicitudes de usuario verifican su JWT con Auth y los callbacks verifican tokens exclusivos de tarea. El gateway JWT de la función está desactivado para admitir estos callbacks; la validación se realiza dentro de la función. No se comparte una clave administrativa con el frontend o n8n.

Hay una publicación activa como máximo por producto y un límite transaccional de 20 publicaciones por hora y usuario. Ante recepción incierta, se mantiene la reserva para evitar duplicar cargos. Antes de liberar una tarea bloqueada administrativamente, comprobar que sus ejecuciones en n8n terminaron o fueron canceladas.

## Imágenes y descargas

Originales: JPG, PNG o WebP, hasta 10 MB por archivo y 20 imágenes por selección. Resultados: PNG de hasta 8 MB por imagen. Los buckets `product-images` y `product-exports` son privados. Las fotos de referencia tienen URLs firmadas de una hora.

El ZIP incluye las imágenes disponibles de la publicación y se descarga desde Storage con enlaces de cinco minutos. Para conjuntos grandes se divide en partes de aproximadamente 32 MB y la web ofrece un enlace por parte, evitando los límites de tamaño de Vercel y Storage.

El estilo Ópticas rápido identifica las fotos una sola vez con `gpt-4.1-mini`. Solicita cuatro composiciones simultáneas a `gpt-image-2.5-sunburst`, a 1024×1024 y calidad rápida (`low`), sin revisiones de IA ni regeneraciones automáticas. Selecciona la quinta imagen entre tres guías de compra LARCHER prearmadas, según el lado del producto; incluyen un diagrama visto desde arriba y pasos para confirmar la compra. Añade el logo pequeño original a las imágenes 2 a 5 y copia el logo centrado sobre blanco como sexto archivo. Necesita foto frontal, posterior real y vehículo(s); el lado debe figurar en título o descripción. La portada muestra la óptica grande delante y vehículos compatibles pequeños detrás, sin caja, textos añadidos ni logo. Revisar las imágenes antes de publicar. El tiempo real depende del proveedor; las pruebas simuladas no miden latencia de generación.

## Borrado

Se pueden borrar productos de forma individual o masiva (hasta 100 seleccionados), y sus imágenes generadas individualmente, por selección o como conjunto. Siempre se pide confirmación; no hay papelera. El borrado usa Storage API para limpiar archivos, carpetas anidadas y ZIP, y después elimina los registros.

La propiedad de toda la selección se verifica antes de actuar. Se bloquea el borrado mientras hay una publicación activa y se bloquean nuevas generaciones y cargas durante la eliminación. Si se borran algunas imágenes, el ZIP se vuelve a crear con las restantes. Al borrar productos se elimina su historial y tareas, pero no las carpetas locales de origen.

## Comprobaciones

```sh
npm test
npm run typecheck
npm run build
```

Hay pruebas de planes de 1, 3, 5, 10 y 20 imágenes y de combinación de flujos, validación de entradas y borrado de almacenamiento paginado. `tests/sql/publication_styles.sql` verifica reserva, contexto de un solo uso, coordinación de dos flujos, finalización parcial y callbacks idempotentes dentro de una transacción que se revierte.

La prueba real previa de OP101629 produjo cinco PNG y un ZIP verificado; sus archivos e historial se conservaron durante la migración de estilos. Para este cambio se probaron los flujos con datos simulados y no se generaron imágenes pagas adicionales. El borrado también se verificó con productos descartables, preservando OP101629.

## Despliegue

La función Supabase vive en `supabase/functions/ecommerce-control/`. La exportación vigente de n8n está en `n8n/workflow.json`; `n8n/workflow-legacy.ts` conserva la fuente anterior. El workflow remoto está publicado. El diseño anterior completó la prueba de seis archivos, callback y ZIP; la revisión actual pasó la prueba de composición 1126884 sin consumo adicional. Su prueba completa con IA queda pendiente de cargar un producto. Ambas carpetas se validan aparte del compilador de Next.js. Las migraciones locales ya fueron aplicadas al proyecto remoto; no ejecutarlas nuevamente sobre la misma base.

Para Vercel, usar la carpeta que contiene `package.json` como raíz, framework Next.js, Node 22 y `npm run build`. Cargar las variables públicas de `.env.local` y el dominio final en `APP_URL`, y configurar el dominio en Supabase Auth. La web está desplegada en https://studioecommerceai.vercel.app con las variables públicas configuradas en producción. El asesor de Supabase informa que la protección contra contraseñas filtradas está desactivada; se administra en la configuración de Auth.

## Catálogo flexible

SKU y categoría son opcionales. Un SKU informado sigue siendo único por cuenta; varios productos pueden quedar sin SKU. Desde Perfil se pueden agregar y renombrar categorías; el cambio de nombre actualiza sus productos en una transacción. Los nombres visibles de los estilos se guardan por cuenta, conservan sus IDs y conexiones, y se copian en las nuevas publicaciones para preservar el historial.

El catálogo separa los productos pendientes de los que ya generaron imágenes, con borde y distintivo violeta. Se considera procesado si conserva imágenes generadas (incluidos resultados parciales) o tiene una publicación completada; un intento fallido sin imágenes no lo marca.

Migración: `010_flexible_catalog.sql`. Verificación: 10 pruebas Node, TypeScript, compilación y `tests/sql/flexible_catalog.sql` con rollback. El workflow pasó las pruebas 1136380 y 1136386 con categoría vacía/libre y SKU vacío, sin llamadas pagas.

## Cambios locales: fotos, descarga masiva y ambos lados

Estos cambios aún no están publicados. No se aplicó la migración 011 ni se actualizó el workflow remoto.

- Al editar un producto se pueden agregar fotos o eliminar originales, también desde Stock. Las operaciones de fotos son inmediatas y llevan confirmación al borrar. La base impide borrar referencias durante una generación.
- En Publicaciones AI se pueden seleccionar hasta 100 publicaciones con imágenes, incluidos resultados parciales de trabajos finalizados. La descarga usa carpetas por título del producto y una subcarpeta por publicación. Los nombres repetidos se desambiguan; los lotes grandes se dividen en ZIP de aproximadamente 32 MB, preparados en el navegador. Se incluyen solo imágenes generadas autorizadas para la cuenta.
- El workflow local reconoce «sirve para los dos lados», «ambos lados», «derecho e izquierdo» y variantes. La compatibilidad explícita bilateral prevalece sobre un lado del título. Se conserva una sola pieza real y se usa la guía Ambos. `n8n/product-side.mjs` contiene el criterio común; `node n8n/sync-product-side.mjs` sincroniza los tres nodos de la exportación local sin conectarse a n8n.

### Prueba sin servicios remotos

`npm run dev:demo` abre http://localhost:3000 con URL y clave de Supabase vacías, aunque exista `.env.local`. Entrar en «Explorar demostración», abrir un producto y editarlo para agregar o borrar fotos locales. Los datos de demostración se pierden al recargar. Esta demostración no genera IA ni tiene publicaciones reales para descargar.

`npm test`, `npm run typecheck` y `npm run build` verifican el código. `npm run test:sql` usa PGlite (PostgreSQL en memoria, solo como dependencia de desarrollo) para probar la migración de borrado con datos descartables: originales, generadas, pertenencia, permisos y bloqueo durante generación. No sustituye una instancia completa de Supabase para pruebas integrales de Auth, Storage y Edge Functions.

Para probar fotos y descargas con datos reales hace falta conectar un entorno Supabase de pruebas aislado y aplicar allí `011_delete_original_images.sql`. Antes de importar el workflow en un n8n de pruebas, configurar sus endpoints de Supabase y un webhook independiente del de producción. No usar el proyecto de producción para estas pruebas.
