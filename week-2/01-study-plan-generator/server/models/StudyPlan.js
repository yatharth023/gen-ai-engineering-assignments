import mongoose from "mongoose";
const taskSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true, maxlength: 500 },
  completed: { type: Boolean, default: false },
});
const schema = new mongoose.Schema(
  {
    goalId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "StudyGoal",
      required: true,
    },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    generatedPlan: { type: String, default: "", maxlength: 50000 },
    source: { type: String, enum: ["manual", "ai"], default: "manual" },
    previewId: { type: String, trim: true, maxlength: 128 },
    tasks: [taskSchema],
  },
  { timestamps: true },
);
schema.index(
  { previewId: 1 },
  {
    unique: true,
    partialFilterExpression: { previewId: { $type: "string" } },
  },
);
export default mongoose.model("StudyPlan", schema);
