import { llm } from "./llm.service.js";
import {
  STUDY_PLANNER_SYSTEM_PROMPT,
  buildStudyPlannerPrompt,
} from "../prompts/PlanGenerationPrompt.js";

export class PlannerError extends Error {
  constructor(message, status = 502) {
    super(message);
    this.name = "PlannerError";
    this.status = status;
  }
}

function extractModelText(result) {
  if (!result) return "";
  if (typeof result === "string") return result.trim();
  if (typeof result.text === "string" && result.text.trim()) {
    return result.text.trim();
  }
  if (typeof result.content === "string") {
    return result.content.trim();
  }
  if (Array.isArray(result.content)) {
    return result.content
      .map((part) => {
        if (typeof part === "string") return part;
        if (part && typeof part.text === "string") return part.text;
        return "";
      })
      .join("")
      .trim();
  }
  return "";
}

/**
 * Generate a personalized plain-text day-wise study plan using the configured
 * LangChain Gemini model and verified goal + deterministic schedule data.
 */
export async function generateStudyPlan(goal, scheduleOrDays, options = {}) {
  const model = options.llmClient || llm;
  const prompt = buildStudyPlannerPrompt(goal, scheduleOrDays);

  const messages = [
    {
      role: "system",
      content: STUDY_PLANNER_SYSTEM_PROMPT,
    },
    {
      role: "user",
      content: prompt,
    },
  ];

  let result;
  try {
    result = await model.invoke(messages);
  } catch (error) {
    console.error("Planner LLM Invocation Failed:", error?.name || "UnknownError");
    throw new PlannerError("Failed to generate study plan from AI service", 502);
  }

  const generatedPlan = extractModelText(result);

  if (!generatedPlan) {
    throw new PlannerError("AI returned an empty study plan", 502);
  }

  if (generatedPlan.length > 50000) {
    throw new PlannerError(
      "AI generated a study plan exceeding the maximum allowed length",
      502
    );
  }

  return generatedPlan;
}
