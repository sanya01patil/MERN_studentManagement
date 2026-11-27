const assert = require("node:assert/strict");
const { once } = require("node:events");
const express = require("express");
const test = require("node:test");
const createStudentsRouter = require("../routes/students");

let server;
let baseUrl;
const createdStudents = [];

const app = express();
app.use(express.json());
app.use(
  "/api/students",
  createStudentsRouter({
    async create(studentDetails) {
      const student = {
        studentId: "STU-TEST123",
        ...studentDetails,
      };
      createdStudents.push(student);
      return student;
    },
  })
);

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

test("student registration validates input and returns a saved record", async () => {
  const invalidResponse = await fetch(`${baseUrl}/api/students`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ fullName: "Incomplete Student" }),
  });
  assert.equal(invalidResponse.status, 400);
  assert.equal(createdStudents.length, 0);

  const response = await fetch(`${baseUrl}/api/students`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      fullName: "  Asha Student  ",
      email: "  ASHA@example.edu  ",
      password: "student-password-123",
      phone: "+1 555-123-4567",
      dateOfBirth: "2004-04-15",
      course: "BCA",
      semester: "3",
      address: "12 College Road",
    }),
  });

  assert.equal(response.status, 201);
  assert.deepEqual(await response.json(), {
    message: "Student record created successfully.",
    student: {
      studentId: "STU-TEST123",
      fullName: "Asha Student",
      email: "asha@example.edu",
      course: "BCA",
      semester: 3,
    },
  });
  assert.equal(createdStudents.length, 1);
  assert.ok(createdStudents[0].dateOfBirth instanceof Date);
  assert.notEqual(createdStudents[0].passwordHash, "student-password-123");
  assert.match(createdStudents[0].passwordHash, /^[0-9a-f]{32}:[0-9a-f]{128}$/);
});

test("student registration rejects invalid semester and duplicate email", async () => {
  const invalidSemester = await fetch(`${baseUrl}/api/students`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      fullName: "Asha Student",
      email: "asha@example.edu",
      password: "student-password-123",
      phone: "+1 555-123-4567",
      dateOfBirth: "2004-04-15",
      course: "BCA",
      semester: "13",
      address: "12 College Road",
    }),
  });
  assert.equal(invalidSemester.status, 400);

  const duplicateEmailApp = express();
  duplicateEmailApp.use(express.json());
  duplicateEmailApp.use(
    "/api/students",
    createStudentsRouter({
      async create() {
        const error = new Error("duplicate key");
        error.code = 11000;
        throw error;
      },
    })
  );
  const duplicateServer = duplicateEmailApp.listen(0, "127.0.0.1");
  await once(duplicateServer, "listening");
  const duplicateUrl = `http://127.0.0.1:${duplicateServer.address().port}/api/students`;

  try {
    const duplicateResponse = await fetch(duplicateUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName: "Asha Student",
        email: "asha@example.edu",
        password: "student-password-123",
        phone: "+1 555-123-4567",
        dateOfBirth: "2004-04-15",
        course: "BCA",
        semester: "3",
        address: "12 College Road",
      }),
    });
    assert.equal(duplicateResponse.status, 409);
  } finally {
    duplicateServer.close();
    await once(duplicateServer, "close");
  }
});