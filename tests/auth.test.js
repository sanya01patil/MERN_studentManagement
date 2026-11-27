const assert = require("node:assert/strict");
const { once } = require("node:events");
const express = require("express");
const test = require("node:test");
const createAuthRouter = require("../routes/auth");

const app = express();
app.use(express.json());
app.use(
  "/api/auth",
  createAuthRouter({
    username: "admin",
    password: "correct-horse-battery-42",
    sessionSecret: "test-secret-with-more-than-thirty-two-characters",
    secureCookies: false,
  })
);

let server;
let baseUrl;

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

test("admin sessions require valid credentials and are revoked on logout", async () => {
  const invalidLogin = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: "admin", password: "incorrect" }),
  });
  assert.equal(invalidLogin.status, 401);

  const login = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      username: "admin",
      password: "correct-horse-battery-42",
    }),
  });
  assert.equal(login.status, 200);

  const setCookie = login.headers.get("set-cookie");
  assert.match(setCookie, /HttpOnly/);
  assert.match(setCookie, /SameSite=Lax/);
  const cookie = setCookie.split(";")[0];

  const authenticatedSession = await fetch(`${baseUrl}/api/auth/session`, {
    headers: { Cookie: cookie },
  });
  assert.deepEqual(await authenticatedSession.json(), {
    authenticated: true,
    username: "admin",
  });

  const tamperedSession = await fetch(`${baseUrl}/api/auth/session`, {
    headers: { Cookie: `${cookie}tampered` },
  });
  assert.equal(tamperedSession.status, 401);

  const logout = await fetch(`${baseUrl}/api/auth/logout`, {
    method: "POST",
    headers: { Cookie: cookie },
  });
  assert.equal(logout.status, 200);
  assert.match(logout.headers.get("set-cookie"), /Max-Age=0/);

  const revokedSession = await fetch(`${baseUrl}/api/auth/session`, {
    headers: { Cookie: cookie },
  });
  assert.equal(revokedSession.status, 401);
});
