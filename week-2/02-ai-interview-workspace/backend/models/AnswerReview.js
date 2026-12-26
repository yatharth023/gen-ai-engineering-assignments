import mongoose from "mongoose";

export const EVALUATION_RUBRICS = ["conceptual", "coding"];

const answerReviewSchema = new mongoose.Schema(
  {
    profileId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "InterviewProfile",
      required: [true, "profileId is required"],
      index: true,
    },
    question: {
      type: String,
      required: [true, "question is required"],
      trim: true,
      minlength: [1, "question cannot be empty"],
    },
    answer: {
      type: String,
      required: [true, "answer is required"],
      trim: true,
      minlength: [1, "answer cannot be empty"],
    },
    feedback: {
      type: String,
      required: [true, "feedback is required"],
      trim: true,
      minlength: [1, "feedback cannot be empty"],
    },
    rubric: {
      type: String,
      enum: {
        values: EVALUATION_RUBRICS,
        message: "rubric must be conceptual or coding",
      },
      default: "conceptual",
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  }
);

answerReviewSchema.index({ profileId: 1, createdAt: -1 });

const AnswerReview = mongoose.model("AnswerReview", answerReviewSchema);

export default AnswerReview;
