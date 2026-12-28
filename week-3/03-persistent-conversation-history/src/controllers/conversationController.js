import defaultConversationService from "../services/conversationService.js";
import { validateConversationId } from "../utils/validation.js";

/**
 * GET /api/conversations
 * Returns all saved conversation metadata ordered most-recently-updated first.
 * Response shape: [{ id, title, updatedAt }, ...]
 * Does not invoke Gemini or any other LLM.
 */
export async function handleListConversations(req, res, next) {
  try {
    const conversationService =
      req.app.locals.conversationService || defaultConversationService;
    const conversations = await conversationService.listConversations();

    const payload = conversations.map((conversation) => ({
      id: conversation.id,
      title: conversation.title,
      updatedAt:
        conversation.updatedAt instanceof Date
          ? conversation.updatedAt.toISOString()
          : conversation.updatedAt,
    }));

    return res.status(200).json(payload);
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/conversations/:id/messages
 * Validates the conversation ID (400), confirms the Conversation document exists
 * (404 if missing), and returns its messages in chronological order
 * ({ role, content } only). Does not invoke Gemini or any other LLM.
 */
export async function handleGetConversationMessages(req, res, next) {
  const validation = validateConversationId(req.params.id);
  if (!validation.valid) {
    return res.status(400).json({ error: validation.error });
  }

  const conversationId = validation.value;

  try {
    const conversationService =
      req.app.locals.conversationService || defaultConversationService;

    const conversation =
      await conversationService.getConversationById(conversationId);

    if (!conversation) {
      return res.status(404).json({
        error: `Conversation '${conversationId}' was not found.`,
      });
    }

    const messages =
      await conversationService.getMessagesByConversationId(conversationId);

    return res.status(200).json({
      conversationId,
      messages: messages.map((message) => ({
        role: message.role,
        content: message.content,
      })),
    });
  } catch (error) {
    return next(error);
  }
}
