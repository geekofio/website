export default {
  fetch(request: Request): Response {
    if (new URL(request.url).pathname === '/api/health') return Response.json({ ok: true });
    return Response.json({ error: 'not found' }, { status: 404 });
  },
} satisfies ExportedHandler;
