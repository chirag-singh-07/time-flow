import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { signSessionToken, verifySessionToken } from "../lib/auth.js";

describe("web auth session tokens", () => {
  it("signs and verifies a valid session JWT", async () => {
    process.env.AUTH_SECRET = "test-secret-key-at-least-32-characters-long";
    const token = await signSessionToken({
      userId: "user_123",
      email: "studio@timeflow.local",
      name: "Studio Producer",
      role: "ADMIN",
    });

    const decoded = await verifySessionToken(token);
    assert.ok(decoded);
    assert.equal(decoded.userId, "user_123");
    assert.equal(decoded.email, "studio@timeflow.local");
    assert.equal(decoded.role, "ADMIN");
  });

  it("rejects tampered tokens", async () => {
    process.env.AUTH_SECRET = "test-secret-key-at-least-32-characters-long";
    const decoded = await verifySessionToken("invalid.jwt.token");
    assert.equal(decoded, null);
  });
});
