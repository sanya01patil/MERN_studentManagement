const crypto = require("node:crypto");
const { promisify } = require("node:util");
const express = require("express");
const Student = require("../models/Student");

const scrypt = promisify(crypto.scrypt);

function createStudentAuthRouter(studentSessions, StudentModel = Student) {
  const router = express.Router();

  router.post("/login", async (request, response) => {
    const { email, password } = request.body || {};
    if (
      typeof email !== "string" ||
      typeof password !== "string" ||
      email.trim().length === 0 ||
      password.length === 0
    ) {
      return response.status(400).json({ message: "Enter your email and password." });
    }

    try {
      const student = await StudentModel.findOne({
        email: email.trim().toLowerCase(),
      }).select("+passwordHash");

      if (!student || !(await verifyPassword(password, student.passwordHash))) {
        return response.status(401).json({ message: "Incorrect email or password." });
      }

      const token = studentSessions.create(student._id.toString());
      studentSessions.setCookie(response, token);
      return response.json({
        message: "Signed in successfully.",
        student: {
          studentId: student.studentId,
          fullName: student.fullName,
        },
      });
    } catch (error) {
      console.error("Student sign-in failed:", error);
      return response.status(500).json({
        message: "Unable to sign in right now. Please try again.",
      });
    }
  });

  router.get("/session", studentSessions.requireStudent, async (request, response) => {
    try {
      const student = await StudentModel.findById(request.studentId)
        .select("studentId fullName")
        .lean();
      if (!student) {
        studentSessions.revoke(request);
        studentSessions.clearCookie(response);
        return response.status(401).json({ message: "Please sign in to continue." });
      }

      return response.json({
        authenticated: true,
        student: {
          studentId: student.studentId,
          fullName: student.fullName,
        },
      });
    } catch (error) {
      console.error("Student session check failed:", error);
      return response.status(500).json({
        message: "Unable to check your session right now.",
      });
    }
  });

  router.post("/logout", (request, response) => {
    studentSessions.revoke(request);
    studentSessions.clearCookie(response);
    return response.json({ message: "Signed out." });
  });

  return router;
}

async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const derivedKey = await scrypt(password, salt, 64);
  return `${salt.toString("hex")}:${derivedKey.toString("hex")}`;
}

async function verifyPassword(password, storedHash) {
  if (typeof storedHash !== "string") {
    return false;
  }

  const [saltHex, keyHex, ...extra] = storedHash.split(":");
  if (
    extra.length > 0 ||
    !/^[0-9a-f]{32}$/i.test(saltHex || "") ||
    !/^[0-9a-f]{128}$/i.test(keyHex || "")
  ) {
    return false;
  }

  const salt = Buffer.from(saltHex, "hex");
  const expectedKey = Buffer.from(keyHex, "hex");
  const actualKey = await scrypt(password, salt, expectedKey.length);
  return crypto.timingSafeEqual(actualKey, expectedKey);
}

module.exports = createStudentAuthRouter;
module.exports.hashPassword = hashPassword;
