const fs = require("node:fs");
const path = require("node:path");
const express = require("express");
const dotenv = require("dotenv");
const mongoose = require("mongoose");
const createAuthRouter = require("./routes/auth");
const createStudentsRouter = require("./routes/students");
const createStudentAuthRouter = require("./routes/studentAuth");
const createStudentSessions = require("./student-sessions");
const createAdminRecordsRouter = require("./routes/adminRecords");

const envPath = path.join(__dirname, ".env.local");
if (fs.existsSync(envPath)) {
  dotenv.config({ path: envPath });
}

function getConfiguration() {
  const {
    ADMIN_EMAIL,
    ADMIN_USERNAME,
    ADMIN_PASSWORD,
    SESSION_SECRET,
    MONGODB_URI,
  } = process.env;
  const configuredAdmin = ADMIN_EMAIL || ADMIN_USERNAME;
  const missing = [];

  if (!configuredAdmin) missing.push("ADMIN_EMAIL");
  if (!ADMIN_PASSWORD) missing.push("ADMIN_PASSWORD");
  if (!SESSION_SECRET) missing.push("SESSION_SECRET");
  if (!MONGODB_URI) missing.push("MONGODB_URI");

  if (missing.length > 0) {
    throw new Error(
      `Missing ${missing.join(", ")}. Copy .env.example to .env.local and set each value.`
    );
  }
  if (ADMIN_PASSWORD.length < 12) {
    throw new Error("ADMIN_PASSWORD must be at least 12 characters.");
  }
  if (SESSION_SECRET.length < 32) {
    throw new Error("SESSION_SECRET must be at least 32 characters.");
  }

  return {
    username: configuredAdmin,
    password: ADMIN_PASSWORD,
    sessionSecret: SESSION_SECRET,
    mongoUri: MONGODB_URI,
    port: Number(process.env.PORT) || 3000,
    secureCookies: process.env.NODE_ENV === "production",
  };
}

function createApp(configuration) {
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "10kb" }));

  app.get("/", (_request, response) => {
    response.sendFile(path.join(__dirname, "index.html"));
  });
  app.get("/login.html", (_request, response) => {
    response.sendFile(path.join(__dirname, "login.html"));
  });
  app.get("/admin/login", (_request, response) => {
    response.sendFile(path.join(__dirname, "login.html"));
  });
  app.get("/home.css", (_request, response) => {
    response.sendFile(path.join(__dirname, "home.css"));
  });
  app.get("/style.css", (_request, response) => {
    response.sendFile(path.join(__dirname, "style.css"));
  });
  app.get("/script.js", (_request, response) => {
    response.sendFile(path.join(__dirname, "script.js"));
  });
  app.get("/students/register", (_request, response) => {
    response.sendFile(path.join(__dirname, "students.html"));
  });
  app.get("/student-registration.css", (_request, response) => {
    response.sendFile(path.join(__dirname, "student-registration.css"));
  });
  app.get("/student-registration.js", (_request, response) => {
    response.sendFile(path.join(__dirname, "student-registration.js"));
  });
  app.get("/students/login", (_request, response) => {
    response.sendFile(path.join(__dirname, "student-login.html"));
  });
  app.get("/students/profile", (_request, response) => {
    response.sendFile(path.join(__dirname, "student-profile.html"));
  });
  app.get("/student-portal.css", (_request, response) => {
    response.sendFile(path.join(__dirname, "student-portal.css"));
  });
  app.get("/student-portal.js", (_request, response) => {
    response.sendFile(path.join(__dirname, "student-portal.js"));
  });
  app.get("/admin/records", (_request, response) => {
    response.sendFile(path.join(__dirname, "admin-records.html"));
  });
  app.get("/admin-records.css", (_request, response) => {
    response.sendFile(path.join(__dirname, "admin-records.css"));
  });
  app.get("/admin-records.js", (_request, response) => {
    response.sendFile(path.join(__dirname, "admin-records.js"));
  });
  const authRouter = createAuthRouter({
    username: configuration.username,
    password: configuration.password,
    sessionSecret: configuration.sessionSecret,
    secureCookies: configuration.secureCookies,
  });
  app.use("/api/auth", authRouter);
  const studentSessions = createStudentSessions(
    configuration.sessionSecret,
    configuration.secureCookies
  );
  app.use("/api/student-auth", createStudentAuthRouter(studentSessions));
  app.use(
    "/api/students",
    createStudentsRouter(undefined, studentSessions)
  );
  app.use("/api/admin", authRouter.requireAdmin, createAdminRecordsRouter());

  return app;
}

const configuration = getConfiguration();
const app = createApp(configuration);

if (require.main === module) {
  mongoose
    .connect(configuration.mongoUri)
    .then(() => {
      console.log("Connected to MongoDB.");
      app.listen(configuration.port, () => {
        console.log(
          `Student Management System login is available at http://localhost:${configuration.port}`
        );
      });
    })
    .catch((error) => {
      console.error(
        `MongoDB connection failed (${error.name}). Check MONGODB_URI and confirm the database is reachable.`
      );
      process.exit(1);
    });
}

module.exports = app;
