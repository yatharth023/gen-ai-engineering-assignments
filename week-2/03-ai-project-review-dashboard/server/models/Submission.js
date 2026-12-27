import mongoose from "mongoose";

const submissionSchema = new mongoose.Schema(
  {
    rubricId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Rubric",
      required: [true, "A valid rubricId reference is required."],
    },
    projectName: {
      type: String,
      required: [true, "Project name is required."],
      trim: true,
      minlength: [1, "Project name cannot be empty."],
      maxlength: [200, "Project name cannot exceed 200 characters."],
    },
    summary: {
      type: String,
      required: [true, "Submission summary is required."],
      trim: true,
      minlength: [1, "Submission summary cannot be empty."],
      maxlength: [10000, "Submission summary cannot exceed 10000 characters."],
    },
    codeExcerpt: {
      type: String,
      default: "",
      maxlength: [20000, "Code excerpt cannot exceed 20000 characters."],
    },
    status: {
      type: String,
      enum: {
        values: ["pending", "reviewed"],
        message: "Status must be either 'pending' or 'reviewed'.",
      },
      default: "pending",
    },
  },
  {
    timestamps: true,
  }
);

const Submission = mongoose.model("Submission", submissionSchema);

export default Submission;
