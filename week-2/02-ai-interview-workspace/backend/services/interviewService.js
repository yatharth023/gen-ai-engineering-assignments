import { geminiClient } from "../config/gemini.js";
import {
  INTERVIEWER_SYSTEM_PROMPT,
  buildInterviewerUserPrompt,
} from "../prompts/interviewerPrompt.js";
import { buildEvaluatorPrompts } from "../prompts/evaluatorPrompt.js";

/**
 * Error thrown when the AI provider fails or returns empty/invalid output.
 */
export class AIServiceError extends Error {
  constructor(message, statusCode = 502) {
    super(message);
    this.name = "AIServiceError";
    this.statusCode = statusCode;
  }
}

/**
 * Extract only the useful final plain text from a LangChain AI response object.
 */
export function extractTextFromAIResponse(result) {
  if (!result) {
    return "";
  }

  if (typeof result === "string") {
    return result.trim();
  }

  if (typeof result.text === "string" && result.text.trim()) {
    return result.text.trim();
  }

  if (typeof result.content === "string") {
    return result.content.trim();
  }

  if (Array.isArray(result.content)) {
    return result.content
      .map((part) => {
        if (typeof part === "string") {
          return part;
        }
        if (part && part.type === "text" && typeof part.text === "string") {
          return part.text;
        }
        if (part && typeof part.text === "string") {
          return part.text;
        }
        return "";
      })
      .join("")
      .trim();
  }

  return "";
}

/**
 * Generate interview questions from a verified MongoDB InterviewProfile.
 * Stateless per invocation—receives all context explicitly.
 */
export async function generateInterviewQuestions(
  profile,
  questionCount,
  options = {}
) {
  const model = options.llmClient || geminiClient;

  const messages = [
    {
      role: "system",
      content: INTERVIEWER_SYSTEM_PROMPT,
    },
    {
      role: "user",
      content: buildInterviewerUserPrompt({
        role: profile.role,
        experienceLevel: profile.experienceLevel,
        topics: profile.topics,
        questionCount,
      }),
    },
  ];

  let result;
  try {
    result = await model.invoke(messages);
  } catch (error) {
    console.error(
      "AI question generation failed:",
      error?.name || "ProviderError"
    );
    throw new AIServiceError(
      "Failed to generate interview questions from the AI provider.",
      502
    );
  }

  const questionsText = extractTextFromAIResponse(result);
  if (!questionsText) {
    throw new AIServiceError(
      "AI provider returned empty output while generating interview questions.",
      502
    );
  }

  return questionsText;
}

/**
 * Evaluate a candidate's answer using a verified MongoDB InterviewProfile and
 * the separate evaluator system prompt.
 */
export async function evaluateCandidateAnswer(
  profile,
  { question, answer, rubric = "conceptual" },
  options = {}
) {
  const model = options.llmClient || geminiClient;

  const { systemPrompt, userPrompt } = buildEvaluatorPrompts({
    role: profile.role,
    experienceLevel: profile.experienceLevel,
    topics: profile.topics,
    question,
    answer,
    rubric,
  });

  const messages = [
    {
      role: "system",
      content: systemPrompt,
    },
    {
      role: "user",
      content: userPrompt,
    },
  ];

  let result;
  try {
    result = await model.invoke(messages);
  } catch (error) {
    console.error("AI answer evaluation failed:", error?.name || "ProviderError");
    throw new AIServiceError(
      "Failed to evaluate answer with the AI provider.",
      502
    );
  }

  const feedback = extractTextFromAIResponse(result);
  if (!feedback) {
    throw new AIServiceError(
      "AI provider returned empty evaluation feedback.",
      502
    );
  }

  return feedback;
}
