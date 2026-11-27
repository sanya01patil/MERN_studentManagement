const crypto = require("node:crypto");

const COOKIE_NAME = "student_session";
const SESSION_DURATION_SECONDS = 8 * 60 * 60;

function getCookie(request) {
  const prefix = `${COOKIE_NAME}=`;
  const cookie = (request.headers.cookie || "")
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(prefix));

  return cookie ? cookie.slice(prefix.length) : "";
}

function createStudentSessions(secret, secureCookies) {
  const sessions = new Map();

  function sign(payload) {
    return crypto
      .createHmac("sha256", secret)
      .update(payload)
      .digest("base64url");
  }

  function create(studentId) {
    const now = Date.now();
    for (const [sessionId, expiresAt] of sessions) {
      if (expiresAt <= now) {
        sessions.delete(sessionId);
      }
    }

    const sessionId = crypto.randomBytes(32).toString("base64url");
    const expiresAt = now + SESSION_DURATION_SECONDS * 1000;
    sessions.set(sessionId, expiresAt);
    const payload = Buffer.from(
      JSON.stringify({ sessionId, studentId, expiresAt })
    ).toString("base64url");

    return `${payload}.${sign(payload)}`;
  }

  function read(request) {
    const token = getCookie(request);
    const separator = token.indexOf(".");
    if (separator < 1 || separator === token.length - 1) {
      return null;
    }

    const payload = token.slice(0, separator);
    const suppliedSignature = Buffer.from(
      token.slice(separator + 1),
      "base64url"
    );
    const expectedSignature = Buffer.from(sign(payload), "base64url");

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
        typeof session.studentId !== "string" ||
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

  function revoke(request) {
    const session = read(request);
    if (session) {
      sessions.delete(session.sessionId);
    }
  }

  function setCookie(response, token) {
    const secure = secureCookies ? "; Secure" : "";
    response.setHeader(
      "Set-Cookie",
      `${COOKIE_NAME}=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${SESSION_DURATION_SECONDS}${secure}`
    );
  }

  function clearCookie(response) {
    const secure = secureCookies ? "; Secure" : "";
    response.setHeader(
      "Set-Cookie",
      `${COOKIE_NAME}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0${secure}`
    );
  }

  function requireStudent(request, response, next) {
    const session = read(request);
    if (!session) {
      return response.status(401).json({ message: "Please sign in to continue." });
    }

    request.studentId = session.studentId;
    return next();
  }

  return { create, read, revoke, setCookie, clearCookie, requireStudent };
}

module.exports = createStudentSessions;
