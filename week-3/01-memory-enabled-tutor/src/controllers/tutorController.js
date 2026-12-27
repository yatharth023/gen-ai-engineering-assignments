import {
  chatWithTutor,
  clearConversation,
} from "../services/tutorService.js";
import {
  validateChatRequest,
  validateConversationId,
} from "../utils/validation.js";

/**
 * POST /api/tutor/chat
 * Validates input, delegates conversation-scoped LLM execution to tutorService,
 * and returns { conversationId, response } with HTTP 200.
 */
export async function handleChat(req, res, next) {
  const validation = validateChatRequest(req.body);
  if (!validation.valid) {
    return res.status(400).json({ error: validation.error });
  }

  try {
    const result = await chatWithTutor({
      conversationId: validation.value.conversationId,
      prompt: validation.value.prompt,
      llmClient: req.app.locals.llmClient,
      memoryService: req.app.locals.memoryService,
      debugTrace: req.app.locals.debugTrace,
    });

    return res.status(200).json(result);
  } catch (error) {
    return next(error);
  }
}

/**
 * DELETE /api/tutor/conversations/:id
 * Validates conversation ID, deletes only that conversation's history,
 * and returns HTTP 204 with no response body.
 */
export function handleClearConversation(req, res, next) {
  const validation = validateConversationId(req.params.id);
  if (!validation.valid) {
    return res.status(400).json({ error: validation.error });
  }

  try {
    clearConversation(validation.value, req.app.locals.memoryService);
    return res.status(204).send();
  } catch (error) {
    return next(error);
  }
}
