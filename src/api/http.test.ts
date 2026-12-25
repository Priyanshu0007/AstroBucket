import { createServer } from 'node:http';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HttpError, messageIn, overNetwork } from './http';
import type { HttpRequest } from './http';

let server: Server;
let base = '';
beforeAll(async () => {
  server = createServer((request, response) => {
    const chunks: Buffer[] = [];
    request.on('data', (chunk: Buffer) => chunks.push(chunk));
    request.on('end', () => {
      response.setHeader('Access-Control-Allow-Origin', '*');
      response.setHeader('Access-Control-Allow-Headers', 'authorization,content-type');
      response.setHeader('Access-Control-Allow-Methods', '*');
      response.setHeader('Access-Control-Expose-Headers', 'X-RateLimit-Remaining');
      response.setHeader('X-RateLimit-Remaining', '7');
      if (request.method === 'OPTIONS') return response.writeHead(204).end();
      if (request.url?.startsWith('/refused')) return response.writeHead(403).end(JSON.stringify({ message: 'No' }));
      if (request.url?.startsWith('/file')) return response.end(Buffer.from([0, 255, 128]));
      response.end(JSON.stringify({ method: request.method, url: request.url, token: request.headers.authorization, body: Buffer.concat(chunks).toString() }));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => server.close());

const send = (path: string, more: Partial<HttpRequest> = {}) => overNetwork({ method: 'GET', url: base + path, headers: {}, params: {}, ...more });

describe('overNetwork', () => {
  it('sends the address, sign-in and JSON, and reads JSON back', async () => {
    const { data, status, headers } = await send('/a%23b', { method: 'POST', headers: { Authorization: 'Bearer t' }, params: { ref: 'a&b', path: undefined }, body: { name: 'é' } });
    expect(status).toBe(200);
    expect(data).toEqual({ method: 'POST', url: '/a%23b?ref=a%26b', token: 'Bearer t', body: '{"name":"é"}' });
    expect(headers['x-ratelimit-remaining']).toBe('7');
  });

  it('gives a file back without changing its bytes', async () => {
    const { data } = await send('/file', { asFile: true });
    expect([...new Uint8Array(await (data as Blob).arrayBuffer())]).toEqual([0, 255, 128]);
  });

  it('keeps the reason for a refusal, even when a file was asked for', async () => {
    const error = await send('/refused', { asFile: true }).catch((reason: unknown) => reason);
    expect(error).toBeInstanceOf(HttpError);
    expect((error as HttpError).response?.status).toBe(403);
    expect(messageIn(error as HttpError)).toBe('No');
  });

  it('has no response when nothing answers', async () => {
    const error = await overNetwork({ method: 'GET', url: 'http://127.0.0.1:1/', headers: {}, params: {} }).catch((reason: unknown) => reason);
    expect(error).toBeInstanceOf(HttpError);
    expect((error as HttpError).response).toBeUndefined();
  });
});
