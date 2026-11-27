const express = require("express");
const Student = require("../models/Student");
const { hashPassword } = require("./studentAuth");

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_PATTERN = /^[0-9+()\-\s]{7,20}$/;

function isNonEmptyString(value) {
  return typeof value === "string" && value.trim().length > 0;
}

function createStudentsRouter(StudentModel = Student, studentSessions) {
  const router = express.Router();

  if (studentSessions) {
    router.get("/me", studentSessions.requireStudent, async (request, response) => {
      try {
        const student = await StudentModel.findById(request.studentId)
          .select(
            "studentId fullName email phone dateOfBirth course semester address marks attendance"
          )
          .lean();
        if (!student) {
          studentSessions.revoke(request);
          studentSessions.clearCookie(response);
          return response.status(404).json({ message: "Student record not found." });
        }

        return response.json({ student });
      } catch (error) {
        console.error("Student profile lookup failed:", error);
        return response.status(500).json({
          message: "Unable to load the student profile. Please try again.",
        });
      }
    });

    router.patch("/me", studentSessions.requireStudent, async (request, response) => {
      const body = request.body || {};
      const allowedFields = new Set(["phone", "address"]);
      const suppliedFields = Object.keys(body);
      if (
        suppliedFields.length === 0 ||
        suppliedFields.some((field) => !allowedFields.has(field))
      ) {
        return response.status(400).json({
          message: "You may update your phone number and address only.",
        });
      }

      const updates = {};
      if (Object.prototype.hasOwnProperty.call(body, "phone")) {
        if (!isNonEmptyString(body.phone) || !PHONE_PATTERN.test(body.phone.trim())) {
          return response.status(400).json({ message: "Enter a valid phone number." });
        }
        updates.phone = body.phone.trim();
      }
      if (Object.prototype.hasOwnProperty.call(body, "address")) {
        if (!isNonEmptyString(body.address) || body.address.trim().length > 300) {
          return response.status(400).json({ message: "Enter a valid address." });
        }
        updates.address = body.address.trim();
      }

      try {
        const student = await StudentModel.findByIdAndUpdate(
          request.studentId,
          { $set: updates },
          { returnDocument: "after", runValidators: true }
        )
          .select(
            "studentId fullName email phone dateOfBirth course semester address marks attendance"
          )
          .lean();
        if (!student) {
          return response.status(404).json({ message: "Student record not found." });
        }

        return response.json({
          message: "Your contact details were updated.",
          student,
        });
      } catch (error) {
        console.error("Student contact update failed:", error);
        return response.status(500).json({
          message: "Unable to update your profile. Please try again.",
        });
      }
    });
  }

  router.post("/", async (request, response) => {
    const body = request.body || {};
    const {
      fullName,
      email,
      password,
      phone,
      dateOfBirth,
      course,
      semester,
      address,
    } = body;

    if (
      !isNonEmptyString(fullName) ||
      !isNonEmptyString(email) ||
      !isNonEmptyString(phone) ||
      !isNonEmptyString(dateOfBirth) ||
      !isNonEmptyString(course) ||
      !isNonEmptyString(address)
    ) {
      return response.status(400).json({ message: "Please complete all required fields." });
    }
    if (typeof password !== "string" || password.length < 10 || password.length > 128) {
      return response.status(400).json({
        message: "Choose a password between 10 and 128 characters.",
      });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const normalizedPhone = phone.trim();
    const birthDate = new Date(dateOfBirth);
    const semesterNumber = Number(semester);

    if (!EMAIL_PATTERN.test(normalizedEmail)) {
      return response.status(400).json({ message: "Enter a valid email address." });
    }
    if (!PHONE_PATTERN.test(normalizedPhone)) {
      return response.status(400).json({ message: "Enter a valid phone number." });
    }
    if (
      Number.isNaN(birthDate.getTime()) ||
      birthDate.getTime() > Date.now()
    ) {
      return response.status(400).json({ message: "Enter a valid date of birth." });
    }
    if (
      !Number.isInteger(semesterNumber) ||
      semesterNumber < 1 ||
      semesterNumber > 12
    ) {
      return response.status(400).json({ message: "Select a valid semester." });
    }

    try {
      const student = await StudentModel.create({
        fullName: fullName.trim(),
        email: normalizedEmail,
        passwordHash: await hashPassword(password),
        phone: normalizedPhone,
        dateOfBirth: birthDate,
        course: course.trim(),
        semester: semesterNumber,
        address: address.trim(),
      });

      return response.status(201).json({
        message: "Student record created successfully.",
        student: {
          studentId: student.studentId,
          fullName: student.fullName,
          email: student.email,
          course: student.course,
          semester: student.semester,
        },
      });
    } catch (error) {
      if (error.code === 11000) {
        return response.status(409).json({
          message: "A student with this email is already registered.",
        });
      }
      if (error.name === "ValidationError") {
        return response.status(400).json({
          message: "Please check the student details and try again.",
        });
      }

      console.error("Student registration failed:", error);
      return response.status(500).json({
        message: "Unable to save the student record. Please try again.",
      });
    }
  });

  return router;
}

module.exports = createStudentsRouter;