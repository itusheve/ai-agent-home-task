import {
  conversationDetailResponseSchema,
  conversationListResponseSchema,
  IDEMPOTENCY_HEADER,
  sendMessageBodySchema,
  submittedMessageResponseSchema,
} from '@app/shared';
import type { RateLimitOptions } from '@fastify/rate-limit';
import type { FastifyInstance, preHandlerAsyncHookHandler } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { getUser } from '../../auth/require-user.ts';
import { toConversationDto, toMessageDto, toRunDto } from './dto.ts';
import type { ConversationsService, Submitted } from './service.ts';

// Loose: validating headers must not drop the others (e.g. the session cookie).
const idempotencyHeaders = z.looseObject({ [IDEMPOTENCY_HEADER]: z.uuid().optional() });
const conversationParams = z.object({ id: z.uuid() });

const toSubmittedDto = ({ conversation, message, run }: Submitted) => ({
  conversation: toConversationDto(conversation),
  message: toMessageDto(message),
  run: toRunDto(run),
});

interface ConversationRouteDeps {
  service: ConversationsService;
  requireUser: preHandlerAsyncHookHandler;
  /** Applied to the routes that create agent work. */
  writeRateLimit: RateLimitOptions;
}

export function registerConversationRoutes(
  app: FastifyInstance,
  { service, requireUser, writeRateLimit }: ConversationRouteDeps,
) {
  void app.register((scope, _options, done) => {
    scope.addHook('preHandler', requireUser);
    const routes = scope.withTypeProvider<ZodTypeProvider>();

    routes.get(
      '/api/conversations',
      { schema: { response: { 200: conversationListResponseSchema } } },
      async (request) => ({
        conversations: (await service.list(getUser(request).id)).map(toConversationDto),
      }),
    );

    routes.post(
      '/api/conversations',
      {
        config: { rateLimit: writeRateLimit },
        schema: {
          headers: idempotencyHeaders,
          body: sendMessageBodySchema,
          response: { 202: submittedMessageResponseSchema },
        },
      },
      async (request, reply) => {
        const submitted = await service.start(getUser(request).id, {
          ...request.body,
          idempotencyKey: request.headers[IDEMPOTENCY_HEADER],
        });
        return reply.status(202).send(toSubmittedDto(submitted));
      },
    );

    routes.get(
      '/api/conversations/:id',
      {
        schema: {
          params: conversationParams,
          response: { 200: conversationDetailResponseSchema },
        },
      },
      async (request) => {
        const { conversation, messages, runs } = await service.get(
          getUser(request).id,
          request.params.id,
        );
        return {
          conversation: toConversationDto(conversation),
          messages: messages.map(toMessageDto),
          runs: runs.map(toRunDto),
        };
      },
    );

    routes.post(
      '/api/conversations/:id/messages',
      {
        config: { rateLimit: writeRateLimit },
        schema: {
          params: conversationParams,
          headers: idempotencyHeaders,
          body: sendMessageBodySchema,
          response: { 202: submittedMessageResponseSchema },
        },
      },
      async (request, reply) => {
        const submitted = await service.sendMessage(getUser(request).id, request.params.id, {
          ...request.body,
          idempotencyKey: request.headers[IDEMPOTENCY_HEADER],
        });
        return reply.status(202).send(toSubmittedDto(submitted));
      },
    );

    done();
  });
}
