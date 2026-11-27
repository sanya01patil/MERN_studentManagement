const express = require("express");
const mongoose = require("mongoose");
const Student = require("../models/Student");

const MAX_SEMESTER = 12;

function isNonEmptyString(value, maximumLength = 100) {
  return (
    typeof value === "string" &&
    value.trim().length > 0 &&
    value.trim().length <= maximumLength
  );
}

function createAdminRecordsRouter(StudentModel = Student) {
  const router = express.Router();

  router.get("/students", async (request, response) => {
    const search =
      typeof request.query.search === "string"
        ? request.query.search.trim().slice(0, 100)
        : "";
    const filter = search
      ? {
          $or: [
            { studentId: new RegExp(escapeRegex(search), "i") },
            { fullName: new RegExp(escapeRegex(search), "i") },
            { email: new RegExp(escapeRegex(search), "i") },
          ],
        }
      : {};

    try {
      const students = await StudentModel.find(filter)
        .select("studentId fullName email course semester")
        .sort({ fullName: 1 })
        .limit(100)
        .lean();
      return response.json({ students });
    } catch (error) {
      console.error("Student list lookup failed:", error);
      return response.status(500).json({ message: "Unable to load students." });
    }
  });

  router.get("/students/:id", async (request, response) => {
    if (!mongoose.isValidObjectId(request.params.id)) {
      return response.status(400).json({ message: "Invalid student record ID." });
    }

    try {
      const student = await StudentModel.findById(request.params.id)
        .select("studentId fullName email course semester marks attendance")
        .lean();
      if (!student) {
        return response.status(404).json({ message: "Student record not found." });
      }

      return response.json({ student });
    } catch (error) {
      console.error("Student academic record lookup failed:", error);
      return response.status(500).json({ message: "Unable to load this student." });
    }
  });

  router.post("/students/:id/marks", async (request, response) => {
    const body = request.body || {};
    const semester = Number(body.semester);
    const marksObtained = Number(body.marksObtained);
    const maximumMarks = Number(body.maximumMarks);

    if (!mongoose.isValidObjectId(request.params.id)) {
      return response.status(400).json({ message: "Invalid student record ID." });
    }
    if (
      !isNonEmptyString(body.subject) ||
      !isNonEmptyString(body.exam) ||
      !Number.isInteger(semester) ||
      semester < 1 ||
      semester > MAX_SEMESTER ||
      !Number.isFinite(marksObtained) ||
      !Number.isFinite(maximumMarks) ||
      marksObtained < 0 ||
      maximumMarks < 1 ||
      marksObtained > maximumMarks ||
      maximumMarks > 1000
    ) {
      return response.status(400).json({ message: "Enter valid marks details." });
    }

    try {
      const student = await StudentModel.findById(request.params.id);
      if (!student) {
        return response.status(404).json({ message: "Student record not found." });
      }

      const subject = body.subject.trim();
      const exam = body.exam.trim();
      const existingMark = student.marks.find(
        (mark) =>
          mark.semester === semester &&
          mark.subject.toLowerCase() === subject.toLowerCase() &&
          mark.exam.toLowerCase() === exam.toLowerCase()
      );
      if (existingMark) {
        existingMark.marksObtained = marksObtained;
        existingMark.maximumMarks = maximumMarks;
        existingMark.recordedAt = new Date();
      } else {
        student.marks.push({
          subject,
          semester,
          exam,
          marksObtained,
          maximumMarks,
        });
      }

      await student.save();
      return response.json({
        message: "Marks saved successfully.",
        marks: student.marks,
      });
    } catch (error) {
      if (error.name === "ValidationError") {
        return response.status(400).json({ message: "Enter valid marks details." });
      }
      console.error("Student marks update failed:", error);
      return response.status(500).json({ message: "Unable to save marks." });
    }
  });

  router.post("/students/:id/attendance", async (request, response) => {
    const body = request.body || {};
    const semester = Number(body.semester);
    const classesHeld = Number(body.classesHeld);
    const classesAttended = Number(body.classesAttended);

    if (!mongoose.isValidObjectId(request.params.id)) {
      return response.status(400).json({ message: "Invalid student record ID." });
    }
    if (
      !isNonEmptyString(body.subject) ||
      !Number.isInteger(semester) ||
      semester < 1 ||
      semester > MAX_SEMESTER ||
      !Number.isInteger(classesHeld) ||
      classesHeld < 1 ||
      classesHeld > 10000 ||
      !Number.isInteger(classesAttended) ||
      classesAttended < 0 ||
      classesAttended > classesHeld
    ) {
      return response.status(400).json({ message: "Enter valid attendance details." });
    }

    try {
      const student = await StudentModel.findById(request.params.id);
      if (!student) {
        return response.status(404).json({ message: "Student record not found." });
      }

      const subject = body.subject.trim();
      const existingAttendance = student.attendance.find(
        (record) =>
          record.semester === semester &&
          record.subject.toLowerCase() === subject.toLowerCase()
      );
      if (existingAttendance) {
        existingAttendance.classesHeld = classesHeld;
        existingAttendance.classesAttended = classesAttended;
        existingAttendance.recordedAt = new Date();
      } else {
        student.attendance.push({
          subject,
          semester,
          classesHeld,
          classesAttended,
        });
      }

      await student.save();
      return response.json({
        message: "Attendance saved successfully.",
        attendance: student.attendance,
      });
    } catch (error) {
      if (error.name === "ValidationError") {
        return response.status(400).json({
          message: "Enter valid attendance details.",
        });
      }
      console.error("Student attendance update failed:", error);
      return response.status(500).json({ message: "Unable to save attendance." });
    }
  });

  return router;
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

module.exports = createAdminRecordsRouter;
