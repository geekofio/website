import { describe, expect, it } from 'vitest';
import worker from './index';

const env = {
  ASSETS: { fetch: () => Promise.resolve(new Response('asset')) },
} as unknown as Parameters<typeof worker.fetch>[1];

async function get(url: string): Promise<Response> {
  return worker.fetch(new Request(url), env);
}

describe('the worker', () => {
  it('sends www to the bare domain, keeping the path and query', async () => {
    const response = await get('https://www.geekofio.com/charter?a=1');
    expect(response.status).toBe(301);
    expect(response.headers.get('location')).toBe('https://geekofio.com/charter?a=1');
  });

  it('redirects www before anything else', async () => {
    const response = await get('https://www.geekofio.com/api/health');
    expect(response.status).toBe(301);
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
    expect(await response.text()).toBe('asset');
  });
});
