// The arena's game reducer: every button press and game event goes through gameReducer.
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { gameReducer, initialState, type Action } from "../app/arena/state";
import type { GameState, TournamentMatch } from "../app/arena/types";

const run = (state: GameState, ...actions: Action[]) => actions.reduce(gameReducer, state);
const match = (agent1: TournamentMatch["agent1"], agent2: TournamentMatch["agent2"]): TournamentMatch =>
  ({ agent1, agent2, winner: null, completed: false });

describe("Game state: setup", () => {
  test("starts on the setup screen with nothing picked, offline, bot vs bot", () => {
    assert.equal(initialState.gamePhase, "setup");
    assert.equal(initialState.selectedGame, null);
    assert.equal(initialState.agent1, null);
    assert.equal(initialState.agent2, null);
    assert.equal(initialState.apiProvider, "offline");
    assert.equal(initialState.gameMode, "bot-vs-bot");
  });

  test("every agent starts the tournament table at zero", () => {
    for (const score of Object.values(initialState.tournamentScores)) {
      assert.deepEqual(score, { wins: 0, losses: 0, ties: 0, points: 0 });
    }
  });

  test("picking a game and two agents stores each choice", () => {
    const s = run(initialState,
      { type: "SELECT_GAME", game: "mancala" },
      { type: "SELECT_AGENT1", agent: "diva" },
      { type: "SELECT_AGENT2", agent: "rookie" });
    assert.equal(s.selectedGame, "mancala");
    assert.equal(s.agent1, "diva");
    assert.equal(s.agent2, "rookie");
  });

  test("starting a game moves to placement, player 1 goes first, and the log is cleared", () => {
    const s = run(initialState,
      { type: "ADD_LOG", message: "old line" },
      { type: "SET_CURRENT_PLAYER", player: 1 },
      { type: "START_GAME" });
    assert.equal(s.gamePhase, "placement");
    assert.equal(s.currentPlayer, 0);
    assert.deepEqual(s.gameLog, []);
  });

  test("switching game mode clears both agent picks", () => {
    const s = run(initialState,
      { type: "SELECT_AGENT1", agent: "chaos" },
      { type: "SELECT_AGENT2", agent: "analyst" },
      { type: "SET_GAME_MODE", mode: "human-vs-bot" });
    assert.equal(s.gameMode, "human-vs-bot");
    assert.equal(s.agent1, null);
    assert.equal(s.agent2, null);
  });
});

describe("Game state: during a match", () => {
  test("commentary goes to the right side of the screen", () => {
    const s = run(initialState,
      { type: "SET_COMMENTARY", player: 0, commentary: "left", isTyping: true },
      { type: "SET_COMMENTARY", player: 1, commentary: "right", isTyping: true });
    assert.equal(s.agent1Commentary, "left");
    assert.equal(s.agent2Commentary, "right");
    assert.equal(s.isTyping1, true);
    assert.equal(s.isTyping2, true);
  });

  test("finishing typing only stops that player's typewriter", () => {
    const s = run(initialState,
      { type: "SET_COMMENTARY", player: 0, commentary: "a", isTyping: true },
      { type: "SET_COMMENTARY", player: 1, commentary: "b", isTyping: true },
      { type: "SET_TYPING_COMPLETE", player: 1 });
    assert.equal(s.isTyping1, true);
    assert.equal(s.isTyping2, false);
  });

  test("log lines are added in order without changing the old state", () => {
    const before = run(initialState, { type: "ADD_LOG", message: "one" });
    const after = gameReducer(before, { type: "ADD_LOG", message: "two" });
    assert.deepEqual(after.gameLog, ["one", "two"]);
    assert.deepEqual(before.gameLog, ["one"]);
  });

  test("a human's move is stored and the game stops waiting for them", () => {
    const s = run(initialState,
      { type: "SET_WAITING_FOR_HUMAN", waiting: true },
      { type: "SET_HUMAN_MOVE", move: "rock" });
    assert.equal(s.humanMove, "rock");
    assert.equal(s.waitingForHuman, false);
  });

  test("the sound button toggles on and off", () => {
    const off = gameReducer(initialState, { type: "TOGGLE_SOUND" });
    assert.equal(off.soundEnabled, !initialState.soundEnabled);
    assert.equal(gameReducer(off, { type: "TOGGLE_SOUND" }).soundEnabled, initialState.soundEnabled);
  });

  test("an error can be shown and then cleared", () => {
    const s = gameReducer(initialState, { type: "SET_ERROR", error: "API down" });
    assert.equal(s.error, "API down");
    assert.equal(gameReducer(s, { type: "CLEAR_ERROR" }).error, null);
  });

  test("reset clears the round but keeps your settings, agents and match history", () => {
    const s = run(initialState,
      { type: "SELECT_AGENT1", agent: "analyst" },
      { type: "SET_THEME", theme: "green" },
      { type: "SET_SPEED", speed: 2 },
      { type: "START_GAME" },
      { type: "ADD_LOG", message: "move" },
      { type: "SET_COMMENTARY", player: 0, commentary: "hi", isTyping: true },
      { type: "SET_ERROR", error: "oops" },
      { type: "RESET_GAME" });
    assert.equal(s.gamePhase, "setup");
    assert.deepEqual(s.gameLog, []);
    assert.equal(s.agent1Commentary, "");
    assert.equal(s.error, null);
    assert.equal(s.agent1, "analyst");
    assert.equal(s.theme, "green");
    assert.equal(s.speedMultiplier, 2);
  });

  test("an unknown action leaves the state exactly as it was", () => {
    const s = gameReducer(initialState, { type: "NOT_A_REAL_ACTION" } as unknown as Action);
    assert.equal(s, initialState);
  });
});

describe("Game state: tournaments", () => {
  const matches = [match("analyst", "chaos"), match("rookie", "diva"), match("strategist", "chaos")];
  const started = gameReducer(initialState, { type: "START_TOURNAMENT", matches });

  test("starting a tournament runs from match 1 with a clean score table", () => {
    const dirty = gameReducer(initialState, { type: "UPDATE_TOURNAMENT_SCORES", agent: "chaos", result: "win" });
    const s = gameReducer(dirty, { type: "START_TOURNAMENT", matches });
    assert.equal(s.tournamentMode, true);
    assert.equal(s.tournamentPhase, "running");
    assert.equal(s.tournamentCurrentMatch, 0);
    assert.deepEqual(s.tournamentScores.chaos, { wins: 0, losses: 0, ties: 0, points: 0 });
  });

  test("a win is worth 3 points, a tie 1, a loss 0", () => {
    const s = run(started,
      { type: "UPDATE_TOURNAMENT_SCORES", agent: "analyst", result: "win" },
      { type: "UPDATE_TOURNAMENT_SCORES", agent: "analyst", result: "tie" },
      { type: "UPDATE_TOURNAMENT_SCORES", agent: "analyst", result: "loss" });
    assert.deepEqual(s.tournamentScores.analyst, { wins: 1, losses: 1, ties: 1, points: 4 });
  });

  test("scoring one agent doesn't touch anyone else or the old table", () => {
    const s = gameReducer(started, { type: "UPDATE_TOURNAMENT_SCORES", agent: "diva", result: "win" });
    assert.equal(s.tournamentScores.diva.points, 3);
    assert.equal(s.tournamentScores.rookie.points, 0);
    assert.equal(started.tournamentScores.diva.points, 0);
  });

  test("recording a result marks only that match as finished", () => {
    const s = gameReducer(started, { type: "UPDATE_TOURNAMENT_MATCH", matchIndex: 1, winner: "diva" });
    assert.deepEqual(s.tournamentMatches[1], { agent1: "rookie", agent2: "diva", winner: "diva", completed: true });
    assert.equal(s.tournamentMatches[0].completed, false);
    assert.equal(started.tournamentMatches[1].completed, false);
  });

  test("moving to the next match advances the counter", () => {
    const s = run(started, { type: "NEXT_TOURNAMENT_MATCH" }, { type: "NEXT_TOURNAMENT_MATCH" });
    assert.equal(s.tournamentCurrentMatch, 2);
  });

  test("stopping before any match finishes goes straight back to setup", () => {
    const s = gameReducer(started, { type: "STOP_TOURNAMENT" });
    assert.equal(s.tournamentPhase, "idle");
    assert.equal(s.tournamentStopped, false);
    assert.equal(s.tournamentMode, false);
    assert.equal(s.gamePhase, "setup");
  });

  test("stopping after a finished match shows partial standings", () => {
    const s = run(started,
      { type: "UPDATE_TOURNAMENT_MATCH", matchIndex: 0, winner: "analyst" },
      { type: "UPDATE_TOURNAMENT_SCORES", agent: "analyst", result: "win" },
      { type: "STOP_TOURNAMENT" });
    assert.equal(s.tournamentPhase, "finished");
    assert.equal(s.tournamentStopped, true);
    assert.equal(s.tournamentScores.analyst.points, 3);
    assert.equal(s.agent1, null);
  });

  test("ending a tournament returns to an empty setup screen", () => {
    const s = run(started,
      { type: "SELECT_AGENT1", agent: "chaos" },
      { type: "SET_GAME_PHASE", phase: "playing" },
      { type: "END_TOURNAMENT" });
    assert.equal(s.tournamentPhase, "idle");
    assert.equal(s.tournamentMode, false);
    assert.equal(s.agent1, null);
    assert.equal(s.gamePhase, "setup");
  });
});
