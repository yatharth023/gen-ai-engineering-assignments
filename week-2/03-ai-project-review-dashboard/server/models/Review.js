import mongoose from "mongoose";

const reviewSchema = new mongoose.Schema(
  {
    submissionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Submission",
      required: [true, "A valid submissionId reference is required."],
    },
    draftFeedback: {
      type: String,
      required: [true, "Draft feedback is required."],
      trim: true,
      minlength: [1, "Draft feedback cannot be empty."],
      maxlength: [30000, "Draft feedback cannot exceed 30000 characters."],
    },
    finalFeedback: {
      type: String,
      default: "",
      trim: true,
      maxlength: [30000, "Final feedback cannot exceed 30000 characters."],
    },
    status: {
      type: String,
      enum: {
        values: ["draft", "approved"],
        message: "Review status must be either 'draft' or 'approved'.",
      },
      default: "draft",
    },
  },
  {
    timestamps: true,
  }
);

const Review = mongoose.model("Review", reviewSchema);

export default Review;
