import express from "express";
import {
  getShoppingAgent,
  extractToolCalls,
  extractFinalResponseText,
} from "../agent/shoppingAgent.js";

/**
 * Create the shopping router with an injectable agent getter/instance (handy for isolated testing).
 */
export function createShoppingRouter({ agent, logger = console } = {}) {
  const router = express.Router();

  router.post("/chat", async (req, res) => {
    const prompt = req.body?.prompt;

    // Validate prompt: must be a non-empty, non-whitespace string
    if (typeof prompt !== "string" || prompt.trim().length === 0) {
      return res.status(400).json({
        error: "Invalid request. 'prompt' must be a non-empty string.",
      });
    }

    const trimmedPrompt = prompt.trim();

    try {
      const activeAgent = agent ?? getShoppingAgent();
      const result = await activeAgent.invoke({
        messages: [
          {
            role: "user",
            content: trimmedPrompt,
          },
        ],
      });

      // Log actual tool names and inputs executed during this request (never log credentials)
      const toolCalls = extractToolCalls(result?.messages);
      if (toolCalls.length === 0) {
        logger.info("[Tool Execution] None (answered directly)");
      } else {
        for (const call of toolCalls) {
          logger.info(
            `[Tool Execution] tool=${call.name} args=${JSON.stringify(call.args)}`
          );
        }
      }

      const responseText = extractFinalResponseText(result);

      if (!responseText) {
        logger.error("[Agent Error] Agent returned an empty or missing final response.");
        return res.status(502).json({
          error: "The shopping advisor could not generate a valid response. Please try again.",
        });
      }

      return res.status(200).json({ response: responseText });
    } catch (error) {
      // Log only safe summary info (no credentials, no full stack returned to client)
      const errorName = error?.name || "Error";
      logger.error(`[Agent Failure] ${errorName}: Upstream agent request failed.`);

      return res.status(502).json({
        error: "Upstream AI or search service failed. Please try again later.",
      });
    }
  });

  return router;
}

export default createShoppingRouter();
