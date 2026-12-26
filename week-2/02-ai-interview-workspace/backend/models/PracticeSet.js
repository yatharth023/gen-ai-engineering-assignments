import mongoose from "mongoose";

const practiceSetSchema = new mongoose.Schema(
  {
    profileId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "InterviewProfile",
      required: [true, "profileId is required"],
      index: true,
    },
    questionsText: {
      type: String,
      required: [true, "questionsText is required"],
      trim: true,
      minlength: [1, "questionsText cannot be empty"],
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  }
);

practiceSetSchema.index({ profileId: 1, createdAt: -1 });

const PracticeSet = mongoose.model("PracticeSet", practiceSetSchema);

export default PracticeSet;
