// Simula Netlify Blobs en una carpeta temporal, para la prueba local y los tests.
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { BlobsServer } from '@netlify/blobs/server';

export async function startLocalBlobs() {
  const directory = await mkdtemp(join(tmpdir(), 'asistente-broker-fotos-'));
  const token = 'local';
  const server = new BlobsServer({ directory, token });
  const { port } = await server.start();
  const edgeURL = `http://127.0.0.1:${port}`;
  process.env.NETLIFY_BLOBS_CONTEXT = Buffer.from(JSON.stringify({
    edgeURL, uncachedEdgeURL: edgeURL, siteID: 'local', token,
  })).toString('base64');
  return async () => {
    await server.stop();
    await rm(directory, { recursive: true, force: true });
  };
}
