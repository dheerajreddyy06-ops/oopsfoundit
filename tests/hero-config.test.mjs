import assert from "node:assert/strict";
import test from "node:test";
import { srcUrl } from "./helpers/ts-loader.mjs";

const { GLASS_HERO_CONFIG, RECOVERY_FIVE_TERMS } = await import(
  srcUrl("src/config/hero.ts")
);

test("RECOVERY_FIVE_TERMS provides five non-empty Oops! Found It recovery steps", () => {
  assert.equal(RECOVERY_FIVE_TERMS.length, 5);
  for (const item of RECOVERY_FIVE_TERMS) {
    assert.ok(item.term.trim().length > 0);
    assert.ok(item.description.trim().length > 20);
  }
});

test("GLASS_HERO_CONFIG stays within bounded, smooth tilt and glow limits", () => {
  assert.ok(GLASS_HERO_CONFIG.maxTiltXDeg > 0 && GLASS_HERO_CONFIG.maxTiltXDeg <= 10);
  assert.ok(GLASS_HERO_CONFIG.maxTiltYDeg > 0 && GLASS_HERO_CONFIG.maxTiltYDeg <= 12);
  assert.ok(GLASS_HERO_CONFIG.glowRadiusPx >= 100);
  assert.ok(GLASS_HERO_CONFIG.shatterDurationMs >= 200);
});
