-- Mantener los destinos existentes y actualizar únicamente el plan del estilo.
update public.publication_styles
set description = 'Ópticas LARCHER: portada sin caja, guía de lado, frente, posterior, un auto ilustrado con el lado señalado y logo centrado.',
    workflow_routes = jsonb_set(workflow_routes, '{0,outputs}', '[{"slot":"portada","brief":"Óptica grande delante y vehículos compatibles pequeños detrás. Fondo blanco, sin caja, textos ni logos."},{"slot":"guia-lado","brief":"Guía ilustrativa del lado correcto y logo original pequeño en una esquina."},{"slot":"frente","brief":"Frente real sobre blanco y logo original pequeño."},{"slot":"posterior","brief":"Vista posterior real sobre blanco y logo original pequeño."},{"slot":"marca","brief":"Un único auto genérico ilustrado con el faro correspondiente resaltado. Logo pequeño a la izquierda."},{"slot":"logo","brief":"Copia del logo original LARCHER."}]'::jsonb)
where id = 'opticas';
