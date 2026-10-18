import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { env } from '../config/env';
import { aiUnavailable, asyncHandler, badRequest, notFound, sendData } from '../lib/errors';
import { logger } from '../lib/logger';
import { prisma } from '../lib/prisma';
import { requireAuth } from '../middleware/auth';
import { aiLimiter } from '../middleware/security';
import { idParam, paginationQuery, validate } from '../middleware/validate';
import { aiReadiness, buildCompletionRequest, runCompletion, streamCompletion, STUDY_MODES } from '../services/ai';
import type { ChatMessage } from '../services/ai/types';
import { extractTextFromUpload } from '../services/extraction.service';
import { body, params, query } from '../types/http';

export const aiRouter = Router();
aiRouter.use(requireAuth);

// ---------------------------------------------------------------------------
// Modes & status
// ---------------------------------------------------------------------------

aiRouter.get(
  '/modes',
  asyncHandler(async (_req, res) => sendData(res, { modes: STUDY_MODES, status: aiReadiness() })),
);

aiRouter.get(
  '/status',
  asyncHandler(async (_req, res) => sendData(res, aiReadiness())),
);

// ---------------------------------------------------------------------------
// Conversations
// ---------------------------------------------------------------------------

const listSchema = z.object({
  ...paginationQuery.shape,
  archived: z.coerce.boolean().optional(),
});

aiRouter.get(
  '/conversations',
  validate({ query: listSchema }),
  asyncHandler(async (req, res) => {
    const input = query<z.infer<typeof listSchema>>(req);
    const userId = req.auth!.user.id;
    const where = { userId, ...(input.archived === undefined ? {} : { archived: input.archived }) };

    const [total, items] = await Promise.all([
      prisma.aIConversation.count({ where }),
      prisma.aIConversation.findMany({
        where,
        orderBy: { updatedAt: 'desc' },
        take: input.limit,
        skip: input.offset,
        select: {
          id: true,
          title: true,
          mode: true,
          subject: true,
          archived: true,
          createdAt: true,
          updatedAt: true,
          _count: { select: { messages: true } },
        },
      }),
    ]);

    return res.json({
      data: items.map((conversation) => ({ ...conversation, messageCount: conversation._count.messages })),
      meta: { total, limit: input.limit, offset: input.offset },
    });
  }),
);

const createConversationSchema = z.object({
  title: z.string().trim().max(120).optional(),
  mode: z.string().trim().max(40).optional(),
  subject: z.string().trim().max(80).optional(),
  level: z.string().trim().max(40).optional(),
});

aiRouter.post(
  '/conversations',
  validate({ body: createConversationSchema }),
  asyncHandler(async (req, res) => {
    const input = body<z.infer<typeof createConversationSchema>>(req);
    const conversation = await prisma.aIConversation.create({
      data: {
        userId: req.auth!.user.id,
        title: input.title?.trim() || 'New conversation',
        mode: input.mode ?? null,
        subject: input.subject ?? null,
        level: input.level ?? req.auth!.user.educationLevel ?? null,
      },
    });
    return sendData(res, conversation, 201);
  }),
);

/** Ownership is enforced by filtering on userId, never by trusting the id alone. */
async function requireOwnedConversation(userId: string, id: string) {
  const conversation = await prisma.aIConversation.findFirst({ where: { id, userId } });
  if (!conversation) throw notFound('That conversation does not exist.');
  return conversation;
}

aiRouter.get(
  '/conversations/:id',
  validate({ params: idParam }),
  asyncHandler(async (req, res) => {
    const { id } = params<{ id: string }>(req);
    const conversation = await requireOwnedConversation(req.auth!.user.id, id);
    const messages = await prisma.aIMessage.findMany({
      where: { conversationId: id },
      orderBy: { createdAt: 'asc' },
    });
    return sendData(res, { conversation, messages });
  }),
);

const updateConversationSchema = z.object({
  title: z.string().trim().min(1, 'A title is required.').max(120).optional(),
  archived: z.boolean().optional(),
  mode: z.string().trim().max(40).nullable().optional(),
  subject: z.string().trim().max(80).nullable().optional(),
});

aiRouter.patch(
  '/conversations/:id',
  validate({ params: idParam, body: updateConversationSchema }),
  asyncHandler(async (req, res) => {
    const { id } = params<{ id: string }>(req);
    const input = body<z.infer<typeof updateConversationSchema>>(req);
    await requireOwnedConversation(req.auth!.user.id, id);

    const conversation = await prisma.aIConversation.update({
      where: { id },
      data: {
        ...(input.title === undefined ? {} : { title: input.title }),
        ...(input.archived === undefined ? {} : { archived: input.archived }),
        ...(input.mode === undefined ? {} : { mode: input.mode }),
        ...(input.subject === undefined ? {} : { subject: input.subject }),
      },
    });
    return sendData(res, conversation);
  }),
);

aiRouter.delete(
  '/conversations/:id',
  validate({ params: idParam }),
  asyncHandler(async (req, res) => {
    const { id } = params<{ id: string }>(req);
    const result = await prisma.aIConversation.deleteMany({ where: { id, userId: req.auth!.user.id } });
    if (result.count === 0) throw notFound('That conversation does not exist.');
    return sendData(res, { deleted: true, id });
  }),
);

aiRouter.delete(
  '/messages/:id',
  validate({ params: idParam }),
  asyncHandler(async (req, res) => {
    const { id } = params<{ id: string }>(req);
    const message = await prisma.aIMessage.findFirst({
      where: { id, conversation: { userId: req.auth!.user.id } },
      select: { id: true },
    });
    if (!message) throw notFound('That message does not exist.');
    await prisma.aIMessage.delete({ where: { id } });
    return sendData(res, { deleted: true, id });
  }),
);

// ---------------------------------------------------------------------------
// Messages (JSON or Server-Sent Events)
// ---------------------------------------------------------------------------

const messageSchema = z.object({
  content: z.string().trim().max(20_000, 'That message is too long.').default(''),
  material: z.string().max(60_000, 'Attach less material in a single message.').optional(),
  mode: z.string().trim().max(40).optional(),
  subject: z.string().trim().max(80).optional(),
  /** When true the response is streamed as text/event-stream. */
  stream: z.boolean().optional().default(false),
  /** Replaces the last assistant message instead of adding a new turn. */
  regenerate: z.boolean().optional().default(false),
});

aiRouter.post(
  '/conversations/:id/messages',
  aiLimiter,
  validate({ params: idParam, body: messageSchema }),
  asyncHandler(async (req, res) => {
    const { id } = params<{ id: string }>(req);
    const input = body<z.infer<typeof messageSchema>>(req);
    const user = req.auth!.user;
    const conversation = await requireOwnedConversation(user.id, id);

    if (!input.content && !input.material) {
      throw badRequest('Please write a question, or attach some study material.');
    }

    const readiness = aiReadiness();
    if (!readiness.usable) {
      throw aiUnavailable('No AI provider is configured on this server, so the assistant cannot answer yet.', {
        provider: readiness.provider,
        setup: readiness.setupHint,
      });
    }

    if (input.regenerate) {
      // Drop the last assistant turn so the retry replaces it rather than stacking.
      const last = await prisma.aIMessage.findFirst({
        where: { conversationId: id, role: 'assistant' },
        orderBy: { createdAt: 'desc' },
        select: { id: true },
      });
      if (last) await prisma.aIMessage.delete({ where: { id: last.id } });
    }

    const userMessage = await prisma.aIMessage.create({
      data: {
        conversationId: id,
        role: 'user',
        content: input.content || '(attached study material)',
      },
    });

    const history = await prisma.aIMessage.findMany({
      where: { conversationId: id, id: { not: userMessage.id }, error: null },
      orderBy: { createdAt: 'asc' },
      select: { role: true, content: true },
    });

    const request = buildCompletionRequest({
      history: history as ChatMessage[],
      context: {
        name: user.name,
        level: user.educationLevel,
        subjects: user.subjects,
        style: null,
        language: user.preferences?.language ?? 'en',
      },
      prompt: input.content,
      material: input.material ?? null,
      modeId: input.mode ?? conversation.mode,
      subject: input.subject ?? conversation.subject,
    });

    const title = conversation.title === 'New conversation' ? deriveTitle(input.content || 'Study material') : null;

    const abort = new AbortController();
    req.on('close', () => abort.abort());
    request.signal = abort.signal;

    // --- Streaming response -------------------------------------------------
    if (input.stream) {
      res.writeHead(200, {
        'content-type': 'text/event-stream; charset=utf-8',
        'cache-control': 'no-cache, no-transform',
        connection: 'keep-alive',
        'x-accel-buffering': 'no',
      });
      res.flushHeaders?.();

      const send = (event: string, data: unknown) => {
        res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      };

      send('user-message', { message: userMessage });

      try {
        const generator = streamCompletion(request);
        let next = await generator.next();
        while (!next.done) {
          send('delta', { text: next.value });
          next = await generator.next();
        }

        const result = next.value;
        const assistantMessage = await prisma.aIMessage.create({
          data: {
            conversationId: id,
            role: 'assistant',
            content: result.content,
            provider: result.provider,
            model: result.model,
            tokenCount: result.usage?.completionTokens ?? null,
            isDemo: result.isDemo,
          },
        });
        await prisma.aIConversation.update({
          where: { id },
          data: { updatedAt: new Date(), ...(title ? { title } : {}) },
        });
        send('done', { message: assistantMessage });
      } catch (error) {
        // A client that navigated away is not an error worth recording.
        if (!abort.signal.aborted) {
          const message = error instanceof Error ? error.message : 'The assistant could not answer.';
          logger.warn('ai stream failed', { conversationId: id, error: message });
          // The student's own message is already saved, so nothing they wrote is lost.
          const saved = await prisma.aIMessage.create({
            data: { conversationId: id, role: 'assistant', content: '', error: message },
          });
          send('failed', { error: message, messageId: saved.id });
        }
      } finally {
        res.end();
      }
      return;
    }

    // --- Single JSON response ----------------------------------------------
    try {
      const result = await runCompletion(request);
      const assistantMessage = await prisma.aIMessage.create({
        data: {
          conversationId: id,
          role: 'assistant',
          content: result.content,
          provider: result.provider,
          model: result.model,
          tokenCount: result.usage?.completionTokens ?? null,
          isDemo: result.isDemo,
        },
      });
      await prisma.aIConversation.update({
        where: { id },
        data: { updatedAt: new Date(), ...(title ? { title } : {}) },
      });
      return sendData(res, { userMessage, assistantMessage, status: readiness }, 201);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'The assistant could not answer.';
      const status = (error as { status?: number }).status;
      logger.warn('ai completion failed', { conversationId: id, status, error: message });
      await prisma.aIMessage.create({
        data: { conversationId: id, role: 'assistant', content: '', error: message },
      });
      throw aiUnavailable(message, { retryable: true, provider: readiness.provider });
    }
  }),
);

function deriveTitle(text: string): string {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  return cleaned.length <= 60 ? cleaned || 'New conversation' : `${cleaned.slice(0, 57)}…`;
}

// ---------------------------------------------------------------------------
// Document upload
// ---------------------------------------------------------------------------

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.uploads.maxBytes, files: 1 },
});

aiRouter.post(
  '/upload',
  upload.single('file'),
  asyncHandler(async (req, res) => {
    const file = req.file;
    if (!file) throw badRequest('No file was received. Choose a PDF, TXT, Markdown or CSV file.');

    const result = await extractTextFromUpload({
      originalname: file.originalname,
      mimetype: file.mimetype,
      buffer: file.buffer,
    });

    if (!result.ok) {
      // Honest failure: never pretend a document was read.
      await prisma.uploadedDocument.create({
        data: {
          userId: req.auth!.user.id,
          filename: file.originalname.slice(0, 200),
          mimeType: file.mimetype,
          sizeBytes: file.size,
          extractedChars: 0,
          status: 'unreadable',
        },
      });
      return sendData(res, { ok: false, reason: result.reason, filename: file.originalname }, 422);
    }

    await prisma.uploadedDocument.create({
      data: {
        userId: req.auth!.user.id,
        filename: file.originalname.slice(0, 200),
        mimeType: file.mimetype,
        sizeBytes: file.size,
        extractedChars: result.characters,
        status: 'ready',
      },
    });

    return sendData(res, {
      ok: true,
      filename: file.originalname,
      kind: result.kind,
      characters: result.characters,
      truncated: result.truncated,
      notice: result.notice,
      /** Returned to the client so the student can review or trim it before sending. */
      text: result.text,
      privacy:
        'The file itself is not stored. Only the extracted text is passed to the assistant when you send it.',
    });
  }),
);
