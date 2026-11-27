const assert = require("node:assert/strict");
const { once } = require("node:events");
const express = require("express");
const mongoose = require("mongoose");
const test = require("node:test");
const createAdminRecordsRouter = require("../routes/adminRecords");
const createAuthRouter = require("../routes/auth");

const adminConfig = {
  username: "admin",
  password: "admin-password-123",
  sessionSecret: "admin-test-secret-with-more-than-thirty-two-characters",
  secureCookies: false,
};
const student = {
  _id: new mongoose.Types.ObjectId(),
  studentId: "STU-TEST001",
  fullName: "Asha Student",
  email: "asha@example.edu",
  course: "BCA",
  semester: 3,
  marks: [],
  attendance: [],
  async save() {},
};

function studentQuery() {
  return {
    select() {
      return this;
    },
    lean: async () => ({
      _id: student._id,
      studentId: student.studentId,
      fullName: student.fullName,
      email: student.email,
      course: student.course,
      semester: student.semester,
      marks: student.marks.map((mark) => ({ ...mark })),
      attendance: student.attendance.map((record) => ({ ...record })),
    }),
    then(resolve, reject) {
      return Promise.resolve(student).then(resolve, reject);
    },
  };
}

const studentModel = {
  find() {
    return {
      select() {
        return this;
      },
      sort() {
        return this;
      },
      limit() {
        return this;
      },
      lean: async () => [
        {
          _id: student._id,
          studentId: student.studentId,
          fullName: student.fullName,
          email: student.email,
          course: student.course,
          semester: student.semester,
        },
      ],
    };
  },
  findById(id) {
    return id === student._id.toString() ? studentQuery() : studentQuery();
  },
};

const app = express();
app.use(express.json());
const authRouter = createAuthRouter(adminConfig);
app.use("/api/auth", authRouter);
app.use(
  "/api/admin",
  authRouter.requireAdmin,
  createAdminRecordsRouter(studentModel)
);

let server;
let baseUrl;
let adminCookie;

test.before(async () => {
  server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

test.after(async () => {
  if (server) {
    server.close();
    await once(server, "close");
  }
});

test("admin-only marks and attendance routes validate and save records", async () => {
  const unauthorized = await fetch(`${baseUrl}/api/admin/students`);
  assert.equal(unauthorized.status, 401);

  const login = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      username: adminConfig.username,
      password: adminConfig.password,
    }),
  });
  assert.equal(login.status, 200);
  adminCookie = login.headers.get("set-cookie").split(";")[0];

  const studentList = await fetch(`${baseUrl}/api/admin/students?search=asha`, {
    headers: { Cookie: adminCookie },
  });
  assert.equal(studentList.status, 200);
  assert.equal((await studentList.json()).students.length, 1);

  const marksUrl = `${baseUrl}/api/admin/students/${student._id}/marks`;
  const markPayload = {
    subject: "Programming",
    semester: "3",
    exam: "Internal 1",
    marksObtained: "42",
    maximumMarks: "50",
  };
  const savedMarks = await fetch(marksUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: adminCookie },
    body: JSON.stringify(markPayload),
  });
  assert.equal(savedMarks.status, 200);
  assert.equal((await savedMarks.json()).marks.length, 1);

  const updatedMarks = await fetch(marksUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: adminCookie },
    body: JSON.stringify({
      ...markPayload,
      subject: "programming",
      marksObtained: "45",
    }),
  });
  assert.equal(updatedMarks.status, 200);
  assert.equal((await updatedMarks.json()).marks.length, 1);
  assert.equal(student.marks[0].marksObtained, 45);

  const invalidMarks = await fetch(marksUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: adminCookie },
    body: JSON.stringify({ ...markPayload, marksObtained: "51" }),
  });
  assert.equal(invalidMarks.status, 400);

  const attendanceUrl = `${baseUrl}/api/admin/students/${student._id}/attendance`;
  const savedAttendance = await fetch(attendanceUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: adminCookie },
    body: JSON.stringify({
      subject: "Programming",
      semester: "3",
      classesHeld: "20",
      classesAttended: "18",
    }),
  });
  assert.equal(savedAttendance.status, 200);
  assert.equal((await savedAttendance.json()).attendance.length, 1);

  const invalidAttendance = await fetch(attendanceUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: adminCookie },
    body: JSON.stringify({
      subject: "Programming",
      semester: "3",
      classesHeld: "20",
      classesAttended: "21",
    }),
  });
  assert.equal(invalidAttendance.status, 400);

  const studentDetails = await fetch(
    `${baseUrl}/api/admin/students/${student._id}`,
    { headers: { Cookie: adminCookie } }
  );
  assert.equal(studentDetails.status, 200);
  const details = await studentDetails.json();
  assert.equal(details.student.marks[0].marksObtained, 45);
  assert.equal(details.student.attendance[0].classesAttended, 18);
});
