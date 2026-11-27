const mongoose = require("mongoose");

const markSchema = new mongoose.Schema({
  subject: {
    type: String,
    required: true,
    trim: true,
    maxlength: 100,
  },
  semester: {
    type: Number,
    required: true,
    min: 1,
    max: 12,
  },
  exam: {
    type: String,
    required: true,
    trim: true,
    maxlength: 100,
  },
  marksObtained: {
    type: Number,
    required: true,
    min: 0,
    max: 1000,
  },
  maximumMarks: {
    type: Number,
    required: true,
    min: 1,
    max: 1000,
  },
  recordedAt: {
    type: Date,
    default: Date.now,
  },
});

const attendanceSchema = new mongoose.Schema({
  subject: {
    type: String,
    required: true,
    trim: true,
    maxlength: 100,
  },
  semester: {
    type: Number,
    required: true,
    min: 1,
    max: 12,
  },
  classesHeld: {
    type: Number,
    required: true,
    min: 1,
    max: 10000,
  },
  classesAttended: {
    type: Number,
    required: true,
    min: 0,
    max: 10000,
    validate: {
      validator(value) {
        return value <= this.classesHeld;
      },
      message: "Classes attended cannot exceed classes held.",
    },
  },
  recordedAt: {
    type: Date,
    default: Date.now,
  },
});

const studentSchema = new mongoose.Schema(
  {
    studentId: {
      type: String,
      unique: true,
      immutable: true,
    },
    fullName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: 254,
      unique: true,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    phone: {
      type: String,
      required: true,
      trim: true,
      match: /^[0-9+()\-\s]{7,20}$/,
    },
    dateOfBirth: {
      type: Date,
      required: true,
    },
    course: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    semester: {
      type: Number,
      required: true,
      min: 1,
      max: 12,
      validate: Number.isInteger,
    },
    address: {
      type: String,
      required: true,
      trim: true,
      maxlength: 300,
    },
    marks: {
      type: [markSchema],
      default: [],
    },
    attendance: {
      type: [attendanceSchema],
      default: [],
    },
  },
  { timestamps: true }
);

studentSchema.pre("validate", function () {
  if (!this.studentId) {
    this.studentId = `STU-${this._id.toString().toUpperCase()}`;
  }
});

module.exports =
  mongoose.models.Student || mongoose.model("Student", studentSchema);