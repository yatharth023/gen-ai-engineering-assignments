import mongoose from "mongoose";

export const EXPERIENCE_LEVELS = ["Beginner", "Intermediate", "Advanced"];

const interviewProfileSchema = new mongoose.Schema(
  {
    role: {
      type: String,
      required: [true, "Role is required"],
      trim: true,
      minlength: [1, "Role cannot be empty"],
      maxlength: [120, "Role must be at most 120 characters"],
    },
    experienceLevel: {
      type: String,
      required: [true, "Experience level is required"],
      enum: {
        values: EXPERIENCE_LEVELS,
        message: "experienceLevel must be Beginner, Intermediate, or Advanced",
      },
    },
    topics: {
      type: [String],
      required: [true, "Topics are required"],
      validate: {
        validator(value) {
          return (
            Array.isArray(value) &&
            value.length > 0 &&
            value.every(
              (topic) => typeof topic === "string" && topic.trim().length > 0
            )
          );
        },
        message: "topics must be a non-empty array of non-empty strings",
      },
    },
  },
  {
    timestamps: true,
  }
);

interviewProfileSchema.pre("validate", function normalizeTopics(next) {
  if (Array.isArray(this.topics)) {
    this.topics = this.topics.map((topic) =>
      typeof topic === "string" ? topic.trim() : topic
    );
  }
  next();
});

interviewProfileSchema.index({ createdAt: -1 });
interviewProfileSchema.index({ role: 1, experienceLevel: 1 });

const InterviewProfile = mongoose.model(
  "InterviewProfile",
  interviewProfileSchema
);

export default InterviewProfile;
