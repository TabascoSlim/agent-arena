import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { generateRoundRobinMatches, getRandomAgent } from "../app/arena/tournament";
import { AGENTS } from "../app/arena/data/config";

const ids = Object.keys(AGENTS);

describe("Tournament", () => {
  test("round robin has one match for every pair of the 5 agents (10 matches)", () => {
    const matches = generateRoundRobinMatches();
    assert.equal(matches.length, 10);
    const pairs = new Set(matches.map((m) => [m.agent1, m.agent2].sort().join("-")));
    assert.equal(pairs.size, 10);
  });

  test("no agent plays itself, and every match starts unplayed", () => {
    for (const m of generateRoundRobinMatches()) {
      assert.notEqual(m.agent1, m.agent2);
      assert.equal(m.completed, false);
      assert.equal(m.winner, null);
    }
  });

  test("every agent plays exactly 4 matches", () => {
    const matches = generateRoundRobinMatches();
    for (const id of ids) {
      assert.equal(matches.filter((m) => m.agent1 === id || m.agent2 === id).length, 4);
    }
  });

  test("a random opponent is never the excluded agent", () => {
    for (const id of ids) {
      for (let i = 0; i < 50; i++) assert.notEqual(getRandomAgent(id as never), id);
    }
  });

  test("a random agent is always one of the 5 agents", () => {
    for (let i = 0; i < 50; i++) assert.ok(ids.includes(getRandomAgent(null)));
  });
});
