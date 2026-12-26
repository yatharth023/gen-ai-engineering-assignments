import crypto from "crypto";
import { llm } from "../services/llm.service.js";
import { STUDY_ASSISTANT_SYSTEM_PROMPT } from "../prompts/ChatSystemPrompt.js";

import StudyGoal from "../models/StudyGoal.js";
import StudyPlan from "../models/StudyPlan.js";
import Conversation from "../models/Conversation.js";
import Message from "../models/Message.js";

import { generateStudyPlan, PlannerError } from "../services/planner.service.js";
import { getHistory, saveTurn } from "../services/memory.service.js";
import {
  calculateStudySchedule,
  isValidObjectIdString,
  MAX_GENERATED_PLAN_LENGTH,
  ScheduleValidationError,
} from "../utils/studySchedule.js";

const PREVIEW_ID_PATTERN = /^[a-zA-Z0-9_-]{8,128}$/;

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isValidIsoTimestamp(value) {
  if (typeof value !== "string" || !value.trim()) return false;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return false;
  return parsed.toISOString() === value;
}

/**
 * POST /api/plans/preview
 * Validates goalId, loads verified goal from MongoDB, computes deterministic
 * inclusive UTC days and total available hours, invokes Gemini, and returns
 * the preview WITHOUT persisting any StudyPlan document.
 */
export async function previewPlan(req, res) {
  try {
    if (!isPlainObject(req.body)) {
      return res.status(400).json({ error: "A valid JSON request body is required" });
    }

    const { goalId } = req.body;

    if (!isValidObjectIdString(goalId)) {
      return res.status(400).json({ error: "A valid MongoDB goalId is required" });
    }

    const normalizedGoalId = goalId.trim();
    const goal = await StudyGoal.findById(normalizedGoalId);

    if (!goal) {
      return res.status(404).json({ error: "Study goal not found" });
    }

    // Validate deadline and hours deterministically BEFORE invoking Gemini.
    let schedule;
    try {
      schedule = calculateStudySchedule(goal);
    } catch (error) {
      if (error instanceof ScheduleValidationError || error.status === 400) {
        return res.status(400).json({ error: error.message });
      }
      throw error;
    }

    // Generate plan via reusable LangChain Gemini planner service.
    let generatedPlan;
    try {
      generatedPlan = await generateStudyPlan(goal, schedule);
    } catch (error) {
      if (error instanceof PlannerError || error.status === 502) {
        return res.status(502).json({
          error: error.message || "Failed to generate study plan from AI service",
        });
      }
      console.error("Preview Planner Error:", error?.name || "UnknownError");
      return res.status(502).json({
        error: "Failed to generate study plan from AI service",
      });
    }

    if (!generatedPlan || !generatedPlan.trim()) {
      return res.status(502).json({ error: "AI returned an empty study plan" });
    }

    return res.status(200).json({
      goalId: goal._id.toString(),
      previewId: crypto.randomUUID(),
      days: schedule.days,
      availableHours: schedule.availableHours,
      goalVersion: goal.updatedAt.toISOString(),
      generatedPlan,
    });
  } catch (error) {
    console.error("Plan Preview Error:", error?.name || "UnknownError");
    return res.status(500).json({ error: "Failed to generate plan preview" });
  }
}

/**
 * POST /api/plans/confirm
 * Validates the student-approved preview, checks the latest MongoDB goal for
 * existence, valid schedule constraints, and version match (optimistic locking),
 * protects against duplicate preview confirmation, and saves exactly one
 * StudyPlan with source: "ai" WITHOUT calling Gemini again.
 */
export async function confirmPlan(req, res) {
  try {
    if (!isPlainObject(req.body)) {
      return res.status(400).json({ error: "A valid JSON request body is required" });
    }

    const { goalId, goalVersion, generatedPlan, previewId } = req.body;

    if (!isValidObjectIdString(goalId)) {
      return res.status(400).json({ error: "A valid MongoDB goalId is required" });
    }

    if (!isValidIsoTimestamp(goalVersion)) {
      return res.status(400).json({
        error: "A valid goalVersion ISO timestamp from preview is required",
      });
    }

    if (typeof generatedPlan !== "string" || !generatedPlan.trim()) {
      return res.status(400).json({
        error: "generatedPlan must be a non-empty string",
      });
    }

    if (generatedPlan.length > MAX_GENERATED_PLAN_LENGTH) {
      return res.status(400).json({
        error: `generatedPlan cannot exceed ${MAX_GENERATED_PLAN_LENGTH.toLocaleString()} characters`,
      });
    }

    if (previewId !== undefined) {
      if (typeof previewId !== "string" || !PREVIEW_ID_PATTERN.test(previewId)) {
        return res.status(400).json({
          error: "previewId must be a valid alphanumeric identifier",
        });
      }
    }

    const normalizedGoalId = goalId.trim();
    const goal = await StudyGoal.findById(normalizedGoalId);

    if (!goal) {
      return res.status(404).json({ error: "Study goal not found" });
    }

    // Revalidate latest goal's deadline and study-hour constraints.
    try {
      calculateStudySchedule(goal);
    } catch (error) {
      if (error instanceof ScheduleValidationError || error.status === 400) {
        return res.status(400).json({ error: error.message });
      }
      throw error;
    }

    // Reject stale previews if the goal changed after preview generation.
    const latestVersion = goal.updatedAt.toISOString();
    if (goalVersion !== latestVersion) {
      return res.status(409).json({
        error:
          "The study goal has changed since this preview was generated. Please generate a fresh preview before confirming.",
        code: "STALE_PREVIEW",
      });
    }

    // Persist the exact approved text submitted by the student (no AI re-invocation).
    const planDocument = {
      goalId: goal._id,
      title: `AI Study Plan: ${goal.subject}`.slice(0, 120),
      generatedPlan,
      source: "ai",
      tasks: [],
      ...(previewId !== undefined ? { previewId } : {}),
    };

    const studyPlan = await StudyPlan.create(planDocument);
    return res.status(201).json(studyPlan);
  } catch (error) {
    if (error && error.code === 11000) {
      return res.status(409).json({
        error:
          "This preview has already been confirmed and saved. Please generate a fresh preview to save another plan.",
        code: "DUPLICATE_CONFIRMATION",
      });
    }
    if (error?.name === "ValidationError" || error?.name === "CastError") {
      return res.status(400).json({ error: error.message });
    }
    console.error("Plan Confirmation Error:", error?.name || "UnknownError");
    return res.status(500).json({ error: "Failed to save study plan" });
  }
}

/**
 * Legacy endpoint kept working for backwards compatibility with existing UI/tests.
 */
export async function generatePlan(req, res) {
  try {
    const { goalId } = req.body ?? {};

    if (!isValidObjectIdString(goalId)) {
      return res.status(400).json({
        error: "A valid goal ID is required",
      });
    }

    const goal = await StudyGoal.findById(goalId.trim());

    if (!goal) {
      return res.status(404).json({
        error: "Study goal not found",
      });
    }

    let schedule;
    try {
      schedule = calculateStudySchedule(goal);
    } catch (error) {
      if (error instanceof ScheduleValidationError || error.status === 400) {
        return res.status(400).json({ error: error.message });
      }
      throw error;
    }

    let generatedPlan;
    try {
      generatedPlan = await generateStudyPlan(goal, schedule);
    } catch (error) {
      return res.status(502).json({
        error: error.message || "Failed to generate study plan from AI service",
      });
    }

    const studyPlan = await StudyPlan.create({
      goalId: goal._id,
      title: `AI Study Plan: ${goal.subject}`.slice(0, 120),
      generatedPlan,
      source: "ai",
      tasks: [],
    });

    return res.status(201).json(studyPlan);
  } catch (error) {
    console.error("Plan Generation Error:", error?.name || "UnknownError");
    return res.status(500).json({
      error: "Failed to generate study plan",
    });
  }
}

export async function chat(req, res) {
  try {
    const { prompt, conversationId } = req.body ?? {};

    if (typeof prompt !== "string" || !prompt.trim()) {
      return res.status(400).json({
        error: "A valid prompt is required",
      });
    }

    if (
      typeof conversationId !== "string" ||
      !/^[a-zA-Z0-9_-]{1,100}$/.test(conversationId)
    ) {
      return res.status(400).json({
        error: "A valid conversation ID is required",
      });
    }

    const userMessage = prompt.trim();
    const history = await getHistory(conversationId);

    const messages = [
      {
        role: "system",
        content: STUDY_ASSISTANT_SYSTEM_PROMPT,
      },
      ...history,
      {
        role: "user",
        content: userMessage,
      },
    ];

    let result;
    try {
      result = await llm.invoke(messages);
    } catch (error) {
      console.error("LLM Error:", error.name);
      return res.status(502).json({
        error: "Failed to generate AI response",
      });
    }

    const response = result.text?.trim();

    if (!response) {
      return res.status(502).json({
        error: "AI returned an empty response",
      });
    }

    await saveTurn(conversationId, userMessage, response);

    return res.status(200).json({
      conversationId,
      response,
    });
  } catch (error) {
    console.error("Chat Error:", error.name);
    return res.status(500).json({
      error: "Failed to process conversation",
    });
  }
}

export async function getConversations(req, res) {
  if (process.env.NODE_ENV === "production") {
    return res.status(403).json({
      error: "Conversation history requires authentication in production",
    });
  }

  try {
    const conversations = await Conversation.find({})
      .sort({ updatedAt: -1, _id: 1 })
      .lean();

    const conversationIds = conversations.map((conversation) => conversation._id);

    const messages = await Message.find({
      conversationId: { $in: conversationIds },
    })
      .sort({ createdAt: 1, _id: 1 })
      .lean();

    const messagesByConversation = new Map();

    for (const message of messages) {
      if (!messagesByConversation.has(message.conversationId)) {
        messagesByConversation.set(message.conversationId, []);
      }
      messagesByConversation.get(message.conversationId).push(message);
    }

    const history = conversations.map((conversation) => ({
      ...conversation,
      messages: messagesByConversation.get(conversation._id) || [],
    }));

    res.set("Cache-Control", "no-store");
    return res.status(200).json({ conversations: history });
  } catch (error) {
    console.error("Conversation History Error:", error.name);
    return res.status(500).json({
      error: "Failed to fetch conversations",
    });
  }
}
