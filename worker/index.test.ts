import { describe, expect, it } from 'vitest';
import worker from './index';

const env = {
  ASSETS: { fetch: (request: Request) => Promise.resolve(new Response(request.url)) },
} as unknown as Parameters<typeof worker.fetch>[1];

async function get(url: string): Promise<Response> {
  return worker.fetch(new Request(url), env);
}

describe('the worker', () => {
  it('sends www to the bare domain, keeping the path and query', async () => {
    const response = await get('https://www.geekofio.com/charter?a=1');
    expect(response.status).toBe(301);
    expect(response.headers.get('location')).toBe('https://geekofio.com/charter?a=1');
    expect(response.headers.get('strict-transport-security')).toBe('max-age=31536000');
  });

  it('sends plain http to https on both hostnames', async () => {
    for (const host of ['geekofio.com', 'www.geekofio.com']) {
      const response = await get(`http://${host}/charter?a=1`);
      expect(response.status).toBe(301);
      expect(response.headers.get('location')).toBe('https://geekofio.com/charter?a=1');
    }
  });

  it('leaves plain http alone on any other hostname', async () => {
    const response = await get('http://127.0.0.1:8787/charter');
    expect(await response.text()).toBe('http://127.0.0.1:8787/charter');
  });

  it('redirects www before anything else', async () => {
    const response = await get('https://www.geekofio.com/api/health');
    expect(response.status).toBe(301);
  });

  it('sends the old reference address to enforcement, keeping the query', async () => {
    for (const path of ['/reference', '/reference/', '/reference.html']) {
      const response = await get(`https://geekofio.com${path}?a=1`);
      expect(response.status, path).toBe(301);
      expect(response.headers.get('location'), path).toBe('https://geekofio.com/enforcement?a=1');
      expect(response.headers.get('strict-transport-security'), path).toBe('max-age=31536000');
    }
  });

  it('answers the health check', async () => {
    const response = await get('https://geekofio.com/api/health');
    expect(await response.json()).toEqual({ ok: true });
  });

  it('answers 404 as JSON under /api', async () => {
    const response = await get('https://geekofio.com/api/nothing');
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: 'not found' });
  });

  it('serves every other path from the assets', async () => {
    const response = await get('https://geekofio.com/charter');
    expect(await response.text()).toBe('https://geekofio.com/charter');
  });
});
