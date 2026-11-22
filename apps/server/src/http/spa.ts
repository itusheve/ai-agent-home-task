import { existsSync } from 'node:fs';
import path from 'node:path';
import fastifyStatic from '@fastify/static';
import type { FastifyInstance } from 'fastify';
import { sendNotFound } from './error-handler.ts';

const isApiRequest = (url: string) => url === '/api' || url.startsWith('/api/');

// Vite emits content-hashed files under /assets: safe to cache forever. Everything else
// (index.html) must be revalidated so a deploy is picked up on the next load.
const IMMUTABLE = 'public, max-age=31536000, immutable';
const REVALIDATE = 'no-cache';
const cacheControlFor = (filePath: string) =>
  filePath.includes(`${path.sep}assets${path.sep}`) ? IMMUTABLE : REVALIDATE;

/**
 * Serves the built React app from the same origin as the API (no CORS) when a build exists.
 * Unknown GETs outside /api fall back to index.html so client-side routes survive a refresh.
 */
export async function registerSpa(app: FastifyInstance, webDistDir: string) {
  const hasBuild = existsSync(webDistDir);
  if (hasBuild) {
    await app.register(fastifyStatic, {
      root: webDistDir,
      wildcard: false,
      cacheControl: false,
      setHeaders: (reply, filePath) => {
        void reply.header('Cache-Control', cacheControlFor(filePath));
      },
    });
  }

  app.setNotFoundHandler((request, reply) => {
    if (hasBuild && request.method === 'GET' && !isApiRequest(request.url)) {
      return reply.sendFile('index.html');
    }
    return sendNotFound(request, reply);
  });
}
