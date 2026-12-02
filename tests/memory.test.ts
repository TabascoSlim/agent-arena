// Rivalry memory: match results, win streaks, and the 500-match history kept in the browser.
import { afterEach, describe, mock, test } from "node:test";
import assert from "node:assert/strict";
import {
  getRecentMatches, getWinRate, importMemory, loadMemory, recordMatch, saveMemory,
  type ArenaMemory, type MatchRecord,
} from "../app/lib/agentMemory";

type Id = "analyst" | "chaos" | "strategist" | "rookie" | "diva";
let n = 0;
const match = (a1: Id, a2: Id, winner: 0 | 1 | null, gameType: MatchRecord["gameType"] = "rps"): MatchRecord => ({
  id: `m${n++}`, timestamp: n, gameType, rounds: 3, duration: 1000, winner,
  agent1: { id: a1, name: a1 }, agent2: { id: a2, name: a2 },
});
const fresh = () => loadMemory(); // with no browser storage, this is an empty memory

// A stand-in for the browser's localStorage
const fakeBrowser = () => {
  const store = new Map<string, string>();
  const g = globalThis as Record<string, unknown>;
  g.window = {};
  g.localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  };
  return store;
};
afterEach(() => {
  const g = globalThis as Record<string, unknown>;
  delete g.window;
  delete g.localStorage;
});

describe("Agent memory", () => {
  test("starts empty for all 5 agents", () => {
    const memory = fresh();
    assert.equal(memory.totalMatches, 0);
    assert.deepEqual(Object.keys(memory.agents).sort(), ["analyst", "chaos", "diva", "rookie", "strategist"]);
    assert.equal(memory.agents.diva.stats.totalGames, 0);
  });

  test("win rate is a rounded percentage, and 0 with no games", () => {
    assert.equal(getWinRate({ wins: 0, losses: 0, ties: 0, totalGames: 0 }), 0);
    assert.equal(getWinRate({ wins: 2, losses: 1, ties: 0, totalGames: 3 }), 67);
  });

  test("a win is recorded for the winner and a loss for the loser", () => {
    const memory = recordMatch(fresh(), match("diva", "chaos", 0));
    assert.equal(memory.totalMatches, 1);
    assert.equal(memory.agents.diva.stats.wins, 1);
    assert.equal(memory.agents.chaos.stats.losses, 1);
    assert.equal(memory.agents.diva.gameStats.rps.wins, 1);
    assert.equal(memory.agents.diva.rivalries.chaos.wins, 1);
    assert.equal(memory.agents.chaos.rivalries.diva.losses, 1);
  });

  test("a tie is recorded as a tie for both agents", () => {
    const memory = recordMatch(fresh(), match("analyst", "rookie", null));
    assert.equal(memory.agents.analyst.stats.ties, 1);
    assert.equal(memory.agents.rookie.stats.ties, 1);
  });

  test("agents not in the match are untouched", () => {
    const memory = recordMatch(fresh(), match("analyst", "rookie", 1));
    assert.equal(memory.agents.diva.stats.totalGames, 0);
  });

  test("recording a match doesn't change the previous memory object", () => {
    const before = fresh();
    recordMatch(before, match("analyst", "rookie", 0));
    assert.equal(before.totalMatches, 0);
    assert.equal(before.agents.analyst.stats.wins, 0);
  });

  test("win streaks grow with wins and reset on a loss", () => {
    let memory = fresh();
    for (let i = 0; i < 3; i++) memory = recordMatch(memory, match("strategist", "chaos", 0));
    assert.equal(memory.agents.strategist.currentWinStreak, 3);
    assert.match(memory.agents.strategist.recentInsights[0], /3-game winning streak/);
    memory = recordMatch(memory, match("strategist", "chaos", 1));
    assert.equal(memory.agents.strategist.currentWinStreak, 0);
    assert.equal(memory.agents.strategist.longestWinStreak, 3);
  });

  test("an opponent you keep losing to becomes your nemesis", () => {
    let memory = fresh();
    for (let i = 0; i < 3; i++) memory = recordMatch(memory, match("rookie", "analyst", 1));
    assert.equal(memory.agents.rookie.nemesis, "analyst");
    assert.equal(memory.agents.analyst.bestMatchup, "rookie");
  });

  test("recent matches between two agents are found in either seat order", () => {
    let memory = fresh();
    memory = recordMatch(memory, match("diva", "chaos", 0, "ttt"));
    memory = recordMatch(memory, match("chaos", "diva", 0, "ttt"));
    memory = recordMatch(memory, match("diva", "rookie", 0, "ttt"));
    assert.equal(getRecentMatches(memory, "diva", "chaos").length, 2);
    assert.equal(getRecentMatches(memory, "diva", "chaos", "rps").length, 0);
  });

  test("saving keeps only the last 500 matches", () => {
    const store = fakeBrowser();
    let memory: ArenaMemory = fresh();
    for (let i = 0; i < 510; i++) memory = recordMatch(memory, match("diva", "chaos", 0));
    saveMemory(memory);
    const saved = JSON.parse([...store.values()][0]) as ArenaMemory;
    assert.equal(saved.matchHistory.length, 500);
    assert.equal(saved.matchHistory.at(-1)?.id, memory.matchHistory.at(-1)?.id, "the newest match is kept");
  });

  test("saved memory loads back after a page reload", () => {
    fakeBrowser();
    saveMemory(recordMatch(fresh(), match("analyst", "diva", 0)));
    const loaded = loadMemory();
    assert.equal(loaded.totalMatches, 1);
    assert.equal(loaded.agents.analyst.stats.wins, 1);
  });

  test("corrupted saved data falls back to an empty memory instead of crashing", () => {
    const store = fakeBrowser();
    store.set("agent-arena-memory", "{not json");
    mock.method(console, "error", () => {}); // the app logs the bad data; that's expected here
    const loaded = loadMemory();
    assert.equal(loaded.totalMatches, 0);
  });

  test("importing a backup rejects invalid JSON", () => {
    fakeBrowser();
    assert.equal(importMemory("nope"), false);
    assert.equal(importMemory(JSON.stringify(fresh())), true);
  });
});
