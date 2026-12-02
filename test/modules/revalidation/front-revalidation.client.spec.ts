import { ConfigService } from '@nestjs/config';
import { FrontRevalidationClient } from '@modules/revalidation/resource/client/front-revalidation.client';

const SECRET = 'a'.repeat(32);

const configWith = (values: Record<string, unknown>) =>
  ({ get: (key: string) => values[key] }) as unknown as ConfigService;

const flush = () => new Promise((resolve) => setImmediate(resolve));

describe('FrontRevalidationClient', () => {
  const fetchMock = jest.fn();
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    fetchMock.mockReset();
    globalThis.fetch = fetchMock as unknown as typeof fetch;
  });

  afterAll(() => {
    globalThis.fetch = originalFetch;
  });

  it('posts the tag with the secret in a header (never in the URL)', async () => {
    fetchMock.mockResolvedValue({ ok: true, status: 200 });
    const client = new FrontRevalidationClient(
      configWith({ FRONT_REVALIDATE_URL: 'http://oliveto_web:3000/', REVALIDATE_SECRET: SECRET }),
    );

    client.revalidate('partners');
    await flush();

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('http://oliveto_web:3000/api/revalidate/');
    expect(url).not.toContain(SECRET);
    expect(init.method).toBe('POST');
    expect(init.headers['x-revalidate-secret']).toBe(SECRET);
    expect(JSON.parse(init.body)).toEqual({ tag: 'partners' });
  });

  it('does nothing when not configured', async () => {
    new FrontRevalidationClient(configWith({})).revalidate('partners');
    await flush();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('never throws when the front is unreachable', async () => {
    fetchMock.mockRejectedValue(new Error('ECONNREFUSED'));
    const client = new FrontRevalidationClient(
      configWith({ FRONT_REVALIDATE_URL: 'http://oliveto_web:3000', REVALIDATE_SECRET: SECRET }),
    );

    expect(() => client.revalidate('partners')).not.toThrow();
    await flush();
  });
});
