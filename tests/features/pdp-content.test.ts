// feature: pdp-content
import assert from "node:assert/strict";
import { test } from "node:test";
import { parseResultsPanel, parseRitualSteps } from "../../lib/validation.ts";

test("empty PDP json fields stay null so pages can render without them", () => {
  assert.equal(parseRitualSteps(null), null);
  assert.equal(parseRitualSteps({}), null);
  assert.equal(parseResultsPanel(null), null);
  assert.equal(parseResultsPanel([]), null);
});

test("valid ritual and results shapes keep their steps and stats", () => {
  const ritual = parseRitualSteps({
    title: "The Evening Radiance Ritual",
    intro: "Transform your skincare routine into an intentional sensory meditation.",
    steps: [
      { number: "1", title: "Awaken the Canvas", body: "Mist or steam first." },
      { number: "2", title: "Warm the Sacred Nectar", body: "Warm three drops." },
    ],
  });
  assert.equal(ritual?.steps.length, 2);
  assert.equal(ritual?.steps[0]?.title, "Awaken the Canvas");

  const results = parseResultsPanel({
    eyebrow: "Documented Efficacy",
    title: "Observed Over 28 Lunar Days",
    intro: "Clinical sensory study with 84 ritualists.",
    attribution: "Independent Third-Party Dermatological Panel",
    stats: [
      { value: "96%", body: "Noticed luminous complexion within 7 days." },
      { value: "100%", body: "Experienced zero pore congestion." },
    ],
  });
  assert.equal(results?.stats[0]?.value, "96%");
  assert.equal(results?.attribution, "Independent Third-Party Dermatological Panel");
});
