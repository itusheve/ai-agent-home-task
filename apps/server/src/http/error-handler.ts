import type { ErrorCode, ErrorResponse } from '@app/shared';
import type { FastifyError, FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { hasZodFastifySchemaValidationErrors } from 'fastify-type-provider-zod';
import { AppError } from './errors.ts';

// Fastify's own 4xx errors (bad JSON, body too large, ...) carry safe messages; map their status to a code.
const CLIENT_ERROR_CODES: Partial<Record<number, ErrorCode>> = {
  413: 'PAYLOAD_TOO_LARGE',
  415: 'UNSUPPORTED_MEDIA_TYPE',
  429: 'RATE_LIMITED',
};

function sendError(
  reply: FastifyReply,
  request: FastifyRequest,
  status: number,
  code: ErrorCode,
  message: string,
  details?: unknown,
) {
  const body: ErrorResponse = {
    error: { code, message, requestId: request.id, ...(details === undefined ? {} : { details }) },
  };
  return reply.status(status).send(body);
}

function handleError(error: FastifyError, request: FastifyRequest, reply: FastifyReply) {
  if (error instanceof AppError) {
    return sendError(reply, request, error.status, error.code, error.message, error.details);
  }
  if (hasZodFastifySchemaValidationErrors(error)) {
    const details = error.validation.map((issue) => ({
      path: issue.instancePath,
      message: issue.message,
    }));
    return sendError(reply, request, 400, 'VALIDATION_ERROR', 'Invalid request', details);
  }
  const status = error.statusCode ?? 500;
  if (status >= 400 && status < 500) {
    return sendError(
      reply,
      request,
      status,
      CLIENT_ERROR_CODES[status] ?? 'BAD_REQUEST',
      error.message,
    );
  }
  // Unknown failure: log everything, return nothing internal.
  request.log.error({ err: error }, 'Unhandled error');
  return sendError(
    reply,
    request,
    500,
    'INTERNAL_ERROR',
    'Something went wrong. Please try again.',
  );
}

export function registerErrorHandling(app: FastifyInstance) {
  app.setErrorHandler(handleError);
}

/** JSON 404 in the shared error shape (used for API routes and non-GET requests). */
export function sendNotFound(request: FastifyRequest, reply: FastifyReply) {
  return sendError(
    reply,
    request,
    404,
    'NOT_FOUND',
    `Route ${request.method} ${request.url} not found`,
  );
}
