interface Env {
  ASSETS: Fetcher;
}

const SITE = 'geekofio.com';
const HSTS = 'max-age=31536000';

export default {
  fetch(request: Request, env: Env): Response | Promise<Response> {
    const url = new URL(request.url);
    const www = url.hostname === `www.${SITE}`;
    if (www || (url.hostname === SITE && url.protocol === 'http:')) {
      url.hostname = SITE;
      url.protocol = 'https:';
      return new Response(null, {
        status: 301,
        headers: { Location: url.toString(), 'Strict-Transport-Security': HSTS },
      });
    }
    if (/^\/reference(\.html|\/)?$/.test(url.pathname)) {
      url.pathname = '/enforcement';
      return new Response(null, {
        status: 301,
        headers: { Location: url.toString(), 'Strict-Transport-Security': HSTS },
      });
    }
    if (url.pathname === '/api/health') return Response.json({ ok: true });
    if (url.pathname.startsWith('/api/')) {
      return Response.json({ error: 'not found' }, { status: 404 });
    }
    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;
