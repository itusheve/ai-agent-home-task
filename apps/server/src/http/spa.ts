import { existsSync } from 'node:fs';
import fastifyStatic from '@fastify/static';
import type { FastifyInstance } from 'fastify';
import { sendNotFound } from './error-handler.ts';

const isApiRequest = (url: string) => url === '/api' || url.startsWith('/api/');

/**
 * Serves the built React app from the same origin as the API (no CORS) when a build exists.
 * Unknown GETs outside /api fall back to index.html so client-side routes survive a refresh.
 */
export async function registerSpa(app: FastifyInstance, webDistDir: string) {
  const hasBuild = existsSync(webDistDir);
  if (hasBuild) {
    await app.register(fastifyStatic, { root: webDistDir, wildcard: false });
  }

  app.setNotFoundHandler((request, reply) => {
    if (hasBuild && request.method === 'GET' && !isApiRequest(request.url)) {
      return reply.sendFile('index.html');
    }
    return sendNotFound(request, reply);
  });
}
