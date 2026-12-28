interface Env {
  ASSETS: Fetcher;
}

const SITE = 'geekofio.com';

export default {
  fetch(request: Request, env: Env): Response | Promise<Response> {
    const url = new URL(request.url);
    const www = url.hostname === `www.${SITE}`;
    if (www || (url.hostname === SITE && url.protocol === 'http:')) {
      url.hostname = SITE;
      url.protocol = 'https:';
      return Response.redirect(url.toString(), 301);
    }
    if (url.pathname === '/api/health') return Response.json({ ok: true });
    if (url.pathname.startsWith('/api/')) {
      return Response.json({ error: 'not found' }, { status: 404 });
    }
    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;
