import { connectDB, disconnectDB } from "../config/db.js";
import Rubric from "../models/Rubric.js";
import Submission from "../models/Submission.js";

const DEFAULT_RUBRIC = {
  title: "MERN Task Manager",
  assignmentInstructions:
    "Build a full-stack Task Manager web application using MongoDB, Express, React, and Node.js. Users should be able to create, view, update, toggle completion status, and delete tasks. The backend must expose a clean REST API with proper HTTP status codes, Mongoose schema persistence, input validation, and centralized error handling.",
  criteria: [
    {
      name: "Core functionality",
      description:
        "Evaluate whether users can create, read, update, toggle status, and delete tasks reliably across the application.",
    },
    {
      name: "API implementation",
      description:
        "Evaluate the Express REST API design, route structure, controller separation, and use of appropriate HTTP methods and status codes.",
    },
    {
      name: "Database integration",
      description:
        "Evaluate Mongoose schema modeling, data types, required fields, timestamps, and persistent MongoDB CRUD operations.",
    },
    {
      name: "Validation and error handling",
      description:
        "Evaluate input validation (missing fields, invalid ObjectIds) and consistent 4xx/5xx error responses without leaking stack traces.",
    },
  ],
};

function getSeedSubmissions(rubricId) {
  return [
    {
      rubricId,
      projectName: "TaskFlow Manager — Full CRUD & Validation",
      summary:
        "Built a MERN task manager with a React dashboard and Express/Mongoose REST API. Supports creating tasks with title, description, priority, and due date; listing tasks filtered by completion status; toggling task completion via PATCH; and deleting tasks. Added express middleware for centralized error handling and ObjectId validation.",
      codeExcerpt: `// routes/taskRoutes.js & controllers/taskController.js
import mongoose from "mongoose";
import Task from "../models/Task.js";

export async function createTask(req, res, next) {
  try {
    const { title, description, priority } = req.body;
    if (!title || typeof title !== "string" || !title.trim()) {
      return res.status(400).json({ error: "Task title is required." });
    }
    const task = await Task.create({
      title: title.trim(),
      description: description?.trim() || "",
      priority: priority || "medium",
    });
    return res.status(201).json(task);
  } catch (err) {
    next(err);
  }
}

export async function deleteTask(req, res, next) {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ error: "Invalid task ID." });
    }
    const deleted = await Task.findByIdAndDelete(req.params.id);
    if (!deleted) {
      return res.status(404).json({ error: "Task not found." });
    }
    return res.status(200).json({ message: "Task deleted." });
  } catch (err) {
    next(err);
  }
}`,
      status: "pending",
    },
    {
      rubricId,
      projectName: "QuickTask Prototype — Summary Only",
      summary:
        "Implemented a basic task tracker in React and Express where users can add new tasks, view them in a list, and mark them as done. Uses MongoDB to store tasks with a title and completed boolean. Planning to add task editing and stricter error responses in the next iteration.",
      codeExcerpt: "",
      status: "pending",
    },
  ];
}

/**
 * Idempotently seed the default rubric and synthetic submissions.
 * Safe to run multiple times without creating duplicate records.
 */
export async function seedDatabase() {
  let rubric = await Rubric.findOne({ title: DEFAULT_RUBRIC.title });
  let rubricCreated = false;

  if (!rubric) {
    rubric = await Rubric.create(DEFAULT_RUBRIC);
    rubricCreated = true;
  }

  const seedSubmissions = getSeedSubmissions(rubric._id);
  let submissionsCreated = 0;

  for (const item of seedSubmissions) {
    const existing = await Submission.findOne({
      rubricId: rubric._id,
      projectName: item.projectName,
    });

    if (!existing) {
      await Submission.create(item);
      submissionsCreated += 1;
    }
  }

  return {
    rubricId: rubric._id.toString(),
    rubricCreated,
    submissionsCreated,
  };
}

// Run directly when invoked via `node utils/seed.js`
const isDirectExecution =
  process.argv[1] && process.argv[1].endsWith("seed.js");

if (isDirectExecution) {
  connectDB()
    .then(async () => {
      const result = await seedDatabase();
      console.log("Seed completed:", result);
      await disconnectDB();
      process.exit(0);
    })
    .catch(async (error) => {
      console.error("Seed failed:", error.message);
      await disconnectDB();
      process.exit(1);
    });
}
