const crypto = require("node:crypto");
const express = require("express");

const COOKIE_NAME = "student_admin_session";
const SESSION_DURATION_SECONDS = 8 * 60 * 60;

function hash(value) {
  return crypto.createHash("sha256").update(value, "utf8").digest();
}

function matchesCredential(value, expected) {
  return crypto.timingSafeEqual(hash(value), hash(expected));
}

function createSessionToken(username, secret, sessions) {
  const sessionId = crypto.randomBytes(32).toString("base64url");
  const expiresAt = Date.now() + SESSION_DURATION_SECONDS * 1000;
  sessions.set(sessionId, expiresAt);

  const payload = Buffer.from(
    JSON.stringify({
      sessionId,
      username,
      expiresAt,
    })
  ).toString("base64url");
  const signature = crypto
    .createHmac("sha256", secret)
    .update(payload)
    .digest("base64url");

  return `${payload}.${signature}`;
}

function readSessionToken(token, secret, sessions) {
  const separator = token.indexOf(".");
  if (separator < 1 || separator === token.length - 1) {
    return null;
  }

  const payload = token.slice(0, separator);
  const suppliedSignature = Buffer.from(token.slice(separator + 1), "base64url");
  const expectedSignature = crypto
    .createHmac("sha256", secret)
    .update(payload)
    .digest();

  if (
    suppliedSignature.length !== expectedSignature.length ||
    !crypto.timingSafeEqual(suppliedSignature, expectedSignature)
  ) {
    return null;
  }

  try {
    const session = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (
      typeof session.sessionId !== "string" ||
      typeof session.username !== "string" ||
      typeof session.expiresAt !== "number" ||
      session.expiresAt <= Date.now() ||
      sessions.get(session.sessionId) !== session.expiresAt
    ) {
      return null;
    }

    return session;
  } catch {
    return null;
  }
}

function getCookie(request, name) {
  const cookieHeader = request.headers.cookie || "";
  const prefix = `${name}=`;
  const cookie = cookieHeader
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(prefix));

  return cookie ? cookie.slice(prefix.length) : "";
}

function createAuthRouter({ username, password, sessionSecret, secureCookies }) {
  const router = express.Router();
  const sessions = new Map();

  router.requireAdmin = (request, response, next) => {
    const session = readSessionToken(
      getCookie(request, COOKIE_NAME),
      sessionSecret,
      sessions
    );
    if (!session) {
      return response.status(401).json({ message: "Admin sign-in is required." });
    }

    request.adminUsername = session.username;
    return next();
  };

  router.post("/login", (request, response) => {
    const { username: submittedUsername, password: submittedPassword } =
      request.body || {};

    if (
      typeof submittedUsername !== "string" ||
      typeof submittedPassword !== "string" ||
      submittedUsername.length === 0 ||
      submittedPassword.length === 0
    ) {
      return response.status(400).json({ message: "Enter your username and password." });
    }

    const validUsername = matchesCredential(submittedUsername, username);
    const validPassword = matchesCredential(submittedPassword, password);

    if (!validUsername || !validPassword) {
      return response.status(401).json({ message: "Incorrect username or password." });
    }

    for (const [sessionId, expiresAt] of sessions) {
      if (expiresAt <= Date.now()) {
        sessions.delete(sessionId);
      }
    }

    const token = createSessionToken(username, sessionSecret, sessions);
    const secure = secureCookies ? "; Secure" : "";
    response.setHeader(
      "Set-Cookie",
      `${COOKIE_NAME}=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${SESSION_DURATION_SECONDS}${secure}`
    );
    return response.json({ message: "Login successful." });
  });

  router.get("/session", (request, response) => {
    const session = readSessionToken(
      getCookie(request, COOKIE_NAME),
      sessionSecret,
      sessions
    );
    if (!session) {
      return response.status(401).json({ authenticated: false });
    }

    return response.json({
      authenticated: true,
      username: session.username,
    });
  });

  router.post("/logout", (request, response) => {
    const session = readSessionToken(
      getCookie(request, COOKIE_NAME),
      sessionSecret,
      sessions
    );
    if (session) {
      sessions.delete(session.sessionId);
    }

    const secure = secureCookies ? "; Secure" : "";
    response.setHeader(
      "Set-Cookie",
      `${COOKIE_NAME}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0${secure}`
    );
    return response.json({ message: "Logged out." });
  });

  return router;
}

module.exports = createAuthRouter;
