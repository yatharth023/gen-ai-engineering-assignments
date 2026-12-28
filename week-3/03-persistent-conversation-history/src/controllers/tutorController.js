import { chatWithTutor } from "../services/aiService.js";
import defaultConversationService from "../services/conversationService.js";
import {
  validateChatRequest,
  validateConversationId,
} from "../utils/validation.js";

/**
 * POST /api/tutor/chat
 * Validates input (400), delegates conversation-scoped MongoDB history loading,
 * Gemini invocation, and post-success persistence to aiService, and returns
 * { conversationId, response } with HTTP 200.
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
      conversationService: req.app.locals.conversationService,
      debugTrace: req.app.locals.debugTrace,
    });

    return res.status(200).json(result);
  } catch (error) {
    return next(error);
  }
}

/**
 * DELETE /api/tutor/conversations/:id
 * Preserves Assignment 01's conversation clearing endpoint, now backed by
 * MongoDB. Deletes only the matching conversation and its messages.
 */
export async function handleClearConversation(req, res, next) {
  const validation = validateConversationId(req.params.id);
  if (!validation.valid) {
    return res.status(400).json({ error: validation.error });
  }

  try {
    const conversationService =
      req.app.locals.conversationService || defaultConversationService;
    await conversationService.deleteConversation(validation.value);
    return res.status(204).send();
  } catch (error) {
    return next(error);
  }
}
