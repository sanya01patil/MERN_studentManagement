const assert = require("node:assert/strict");
const { once } = require("node:events");
const express = require("express");
const test = require("node:test");
const createStudentAuthRouter = require("../routes/studentAuth");
const createStudentsRouter = require("../routes/students");
const createStudentSessions = require("../student-sessions");
const { hashPassword } = require("../routes/studentAuth");

const STUDENT_PASSWORD = "student-password-123";
const student = {
  _id: { toString: () => "student-record-id" },
  studentId: "STU-TEST001",
  fullName: "Asha Student",
  email: "asha@example.edu",
  passwordHash: null,
  phone: "+1 555-123-4567",
  dateOfBirth: new Date("2004-04-15T00:00:00.000Z"),
  course: "BCA",
  semester: 3,
  address: "12 College Road",
};

let server;
let baseUrl;
let sessions;
let storedProfile;

function getPublicStudent() {
  const { passwordHash, ...publicStudent } = storedProfile;
  return { ...publicStudent };
}

const studentModel = {
  findOne(query) {
    return {
      select: async () => (query.email === student.email ? student : null),
    };
  },
  findById(id) {
    assert.equal(id, "student-record-id");
    return {
      select() {
        return {
          lean: async () => getPublicStudent(),
        };
      },
    };
  },
  findByIdAndUpdate(id, update) {
    assert.equal(id, "student-record-id");
    Object.assign(storedProfile, update.$set);
    return {
      select() {
        return {
          lean: async () => getPublicStudent(),
        };
      },
    };
  },
};

const app = express();
app.use(express.json());
sessions = createStudentSessions(
  "student-test-secret-with-more-than-thirty-two-characters",
  false
);
app.use("/api/student-auth", createStudentAuthRouter(sessions, studentModel));
app.use("/api/students", createStudentsRouter(studentModel, sessions));

test.before(async () => {
  student.passwordHash = await hashPassword(STUDENT_PASSWORD);
  storedProfile = { ...student };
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

test("students can access and update only their own allowed profile fields", async () => {
  const incorrectLogin = await fetch(`${baseUrl}/api/student-auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: student.email, password: "wrong-password" }),
  });
  assert.equal(incorrectLogin.status, 401);

  const login = await fetch(`${baseUrl}/api/student-auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: student.email, password: STUDENT_PASSWORD }),
  });
  assert.equal(login.status, 200);
  const setCookie = login.headers.get("set-cookie");
  assert.match(setCookie, /HttpOnly/);
  const cookie = setCookie.split(";")[0];

  const unauthenticatedProfile = await fetch(`${baseUrl}/api/students/me`);
  assert.equal(unauthenticatedProfile.status, 401);

  const profileResponse = await fetch(`${baseUrl}/api/students/me`, {
    headers: { Cookie: cookie },
  });
  assert.equal(profileResponse.status, 200);
  const profileResult = await profileResponse.json();
  assert.equal(profileResult.student.studentId, student.studentId);
  assert.equal(profileResult.student.email, student.email);
  assert.equal("passwordHash" in profileResult.student, false);

  const forbiddenUpdate = await fetch(`${baseUrl}/api/students/me`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Cookie: cookie },
    body: JSON.stringify({ semester: 4 }),
  });
  assert.equal(forbiddenUpdate.status, 400);
  assert.equal(storedProfile.semester, 3);

  const contactUpdate = await fetch(`${baseUrl}/api/students/me`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Cookie: cookie },
    body: JSON.stringify({
      phone: "+1 555-987-6543",
      address: "25 Updated Road",
    }),
  });
  assert.equal(contactUpdate.status, 200);
  const updatedProfile = await contactUpdate.json();
  assert.equal(updatedProfile.student.phone, "+1 555-987-6543");
  assert.equal(updatedProfile.student.address, "25 Updated Road");

  const logout = await fetch(`${baseUrl}/api/student-auth/logout`, {
    method: "POST",
    headers: { Cookie: cookie },
  });
  assert.equal(logout.status, 200);
  const revokedProfile = await fetch(`${baseUrl}/api/students/me`, {
    headers: { Cookie: cookie },
  });
  assert.equal(revokedProfile.status, 401);
});
