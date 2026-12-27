import mongoose from "mongoose";

const criterionSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Criterion name is required."],
      trim: true,
      minlength: [1, "Criterion name cannot be empty."],
      maxlength: [150, "Criterion name cannot exceed 150 characters."],
    },
    description: {
      type: String,
      required: [true, "Criterion description is required."],
      trim: true,
      minlength: [1, "Criterion description cannot be empty."],
      maxlength: [1000, "Criterion description cannot exceed 1000 characters."],
    },
  },
  { _id: false }
);

const rubricSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, "Rubric title is required."],
      trim: true,
      minlength: [1, "Rubric title cannot be empty."],
      maxlength: [200, "Rubric title cannot exceed 200 characters."],
    },
    criteria: {
      type: [criterionSchema],
      required: [true, "Rubric criteria are required."],
      validate: {
        validator(value) {
          return (
            Array.isArray(value) &&
            value.length > 0 &&
            value.every(
              (item) =>
                item &&
                typeof item.name === "string" &&
                item.name.trim().length > 0 &&
                typeof item.description === "string" &&
                item.description.trim().length > 0
            )
          );
        },
        message:
          "Criteria must be a non-empty array where every criterion has a name and description.",
      },
    },
    assignmentInstructions: {
      type: String,
      required: [true, "Assignment instructions are required."],
      trim: true,
      minlength: [1, "Assignment instructions cannot be empty."],
      maxlength: [5000, "Assignment instructions cannot exceed 5000 characters."],
    },
  },
  {
    timestamps: true,
  }
);

const Rubric = mongoose.model("Rubric", rubricSchema);

export default Rubric;
