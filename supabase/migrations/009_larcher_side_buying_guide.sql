update public.publication_styles
set description = 'Ópticas LARCHER: portada sin caja, guía de lado, frente, posterior, guía de compra personalizada y logo centrado.',
    workflow_routes = jsonb_set(workflow_routes, '{0,outputs,4,brief}', '"Guía de compra LARCHER con instrucciones para confirmar el lado, diagrama visto desde arriba y lado del producto señalado."'::jsonb)
where id = 'opticas';
