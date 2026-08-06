import { describe, expect, it } from 'vitest';
import { parseJsonBody } from './http';

describe('bounded JSON request parsing', () => {
  it('rejects bodies larger than the limit before parsing', async () => {
    const request = new Request('http://localhost', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'content-length': '100' },
      body: JSON.stringify({ value: 'small' })
    });

    const result = await parseJsonBody(request, 32);
    expect('error' in result && result.error.status).toBe(413);
  });

  it('bounds chunked bodies without a content-length header', async () => {
    const request = new Request('http://localhost', {
      method: 'POST',
      body: JSON.stringify({ value: 'this is larger than the limit' })
    });

    const result = await parseJsonBody(request, 8);
    expect('error' in result && result.error.status).toBe(413);
  });

  it('parses valid JSON within the limit', async () => {
    const request = new Request('http://localhost', {
      method: 'POST',
      body: JSON.stringify({ value: 'ok' })
    });

    const result = await parseJsonBody<{ value: string }>(request, 1024);
    expect('body' in result && result.body).toEqual({ value: 'ok' });
  });
});
