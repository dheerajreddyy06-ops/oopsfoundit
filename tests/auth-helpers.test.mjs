import assert from "node:assert/strict";
import test from "node:test";
import { srcUrl } from "./helpers/ts-loader.mjs";

const { getDemoIdentity } = await import(srcUrl("src/config/demo.ts"));
const { deriveDemoSecret, formatAuthError, parseJsonSafe } = await import(
  srcUrl("src/utils/auth-helpers.ts")
);

test("formatAuthError maps Firebase error codes into actionable messages", () => {
  assert.match(
    formatAuthError({ code: "auth/invalid-credential" }).message,
    /Incorrect email or password/i
  );
  assert.match(
    formatAuthError({ code: "auth/email-already-in-use" }).message,
    /already exists/i
  );
  assert.match(
    formatAuthError({ code: "auth/unauthorized-domain" }).message,
    /not yet authorized/i
  );
  assert.equal(
    formatAuthError(new Error("Custom message")).message,
    "Custom message"
  );
});

test("parseJsonSafe safely parses valid JSON and recovers on empty or invalid text", async () => {
  const validRes = new Response(JSON.stringify({ ok: true, count: 2 }), {
    status: 200,
  });
  const emptyRes = new Response("", { status: 500 });
  const badRes = new Response("<html>500 Error</html>", { status: 500 });

  assert.deepEqual(await parseJsonSafe(validRes), { ok: true, count: 2 });
  assert.deepEqual(await parseJsonSafe(emptyRes), {});
  assert.deepEqual(await parseJsonSafe(badRes), {});
});

test("deriveDemoSecret produces stable 64-hex secrets isolated by persona and salt", async () => {
  const s1 = await deriveDemoSecret("abcd1234", "seeker");
  const s2 = await deriveDemoSecret("abcd1234", "seeker");
  const s3 = await deriveDemoSecret("abcd1234", "finder");

  assert.equal(s1.length, 64);
  assert.equal(s1, s2);
  assert.notEqual(s1, s3);
  assert.equal(getDemoIdentity("finder").email, "demo.finder@casefile.local");
});
