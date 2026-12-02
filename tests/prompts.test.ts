// What each AI agent is told before it plays: its personality, plus its real history from memory.
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { BASE_PERSONALITIES, buildDynamicSystemPrompt, buildSystemPrompt } from "../app/arena/prompts";
import { AGENTS } from "../app/arena/data/config";
import { loadMemory, recordMatch, type ArenaMemory, type MatchRecord } from "../app/lib/agentMemory";
import type { AgentId, GameType } from "../app/arena/types";

let n = 0;
// Play a match: winner 0 = first agent wins, 1 = second agent wins, null = tie
const play = (memory: ArenaMemory, a1: AgentId, a2: AgentId, winner: 0 | 1 | null, gameType: GameType = "rps"): ArenaMemory =>
  recordMatch(memory, {
    id: `p${n++}`, timestamp: n, gameType, rounds: 3, duration: 1000, winner,
    agent1: { id: a1, name: AGENTS[a1].name }, agent2: { id: a2, name: AGENTS[a2].name },
  } as MatchRecord);
const playMany = (memory: ArenaMemory, times: number, a1: AgentId, a2: AgentId, winner: 0 | 1 | null, gameType: GameType = "rps") => {
  for (let i = 0; i < times; i++) memory = play(memory, a1, a2, winner, gameType);
  return memory;
};
const prompt = (agent: AgentId, opponent: AgentId, memory: ArenaMemory | null, gameType: GameType = "rps") =>
  buildDynamicSystemPrompt(AGENTS[agent], AGENTS[opponent], gameType, memory);

describe("Agent prompts: personalities", () => {
  test("all 5 agents have a personality that introduces them by name", () => {
    for (const id of Object.keys(AGENTS) as AgentId[]) {
      assert.ok(BASE_PERSONALITIES[id].startsWith(`You are ${AGENTS[id].name}`), id);
    }
  });

  test("the basic prompt is just the agent's personality", () => {
    assert.equal(buildSystemPrompt(AGENTS.chaos), BASE_PERSONALITIES.chaos);
  });

  test("with no memory, the prompt has identity and dialogue rules but no history", () => {
    const p = prompt("diva", "rookie", null);
    assert.ok(p.startsWith(BASE_PERSONALITIES.diva));
    assert.match(p, /== YOUR IDENTITY ==/);
    assert.match(p, /== DIALOGUE GUIDELINES ==/);
    assert.doesNotMatch(p, /YOUR HISTORY/);
  });
});

describe("Agent prompts: history from memory", () => {
  test("a brand-new agent is told it's their first time in the arena", () => {
    assert.match(prompt("rookie", "analyst", loadMemory()), /first time in the arena/);
  });

  test("an agent meeting someone new is told it's their first match against them", () => {
    const memory = play(loadMemory(), "rookie", "chaos", 0);
    assert.match(prompt("rookie", "diva", memory), /FIRST match against The Diva/);
  });

  test("playing yourself (YOU vs BOT) never says 'first match against' yourself", () => {
    assert.doesNotMatch(prompt("analyst", "analyst", loadMemory()), /FIRST match against/);
  });

  test("a newer agent gets their exact win-loss-tie record", () => {
    let memory = play(loadMemory(), "strategist", "chaos", 0);
    memory = play(memory, "strategist", "chaos", 1);
    memory = play(memory, "strategist", "chaos", null);
    assert.match(prompt("strategist", "diva", memory), /relatively new with 3 matches under your belt \(1W-1L-1T\)/);
  });

  test("after 10+ matches an agent is a veteran and hears their win rate", () => {
    let memory = playMany(loadMemory(), 7, "analyst", "rookie", 0);
    memory = playMany(memory, 3, "analyst", "rookie", 1);
    assert.match(prompt("analyst", "diva", memory), /veteran with 10 total matches \(7W-3L-0T, 70% win rate\)/);
  });

  test("beating the same opponent 3 times makes the agent feel dominant", () => {
    const memory = playMany(loadMemory(), 3, "chaos", "rookie", 0);
    const p = prompt("chaos", "rookie", memory);
    assert.match(p, /YOUR HISTORY WITH THE ROOKIE/);
    assert.match(p, /Record: 3W-0L-0T/);
    assert.match(p, /You DOMINATE this opponent/);
  });

  test("losing to the same opponent 3 times turns them into a nemesis", () => {
    const memory = playMany(loadMemory(), 3, "chaos", "rookie", 0);
    assert.match(prompt("rookie", "chaos", memory), /This opponent is your NEMESIS/);
  });

  test("3 wins in a row tells the agent they're on a winning streak", () => {
    const memory = playMany(loadMemory(), 3, "diva", "analyst", 0);
    assert.match(prompt("diva", "strategist", memory), /3-game WINNING STREAK/);
  });

  test("winning 70%+ of 5 games in one game type calls it their best game", () => {
    const memory = playMany(loadMemory(), 5, "strategist", "rookie", 0, "mancala");
    assert.match(prompt("strategist", "chaos", memory, "mancala"), /MANCALA is your BEST game \(100% win rate\)/);
  });
});
