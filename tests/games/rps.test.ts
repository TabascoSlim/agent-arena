import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { RPSGame } from "../../app/arena/games/rps";

const round = (game: RPSGame, p1: string, p2: string) => {
  assert.equal(game.makeMove(0, p1), true);
  assert.equal(game.makeMove(1, p2), true);
};

describe("Rock-Paper-Scissors rules", () => {
  // Every pairing of moves and who should win the round (null = tie)
  const outcomes: Array<[string, string, number | null]> = [
    ["Rock", "Scissors", 0], ["Paper", "Rock", 0], ["Scissors", "Paper", 0],
    ["Scissors", "Rock", 1], ["Rock", "Paper", 1], ["Paper", "Scissors", 1],
    ["Rock", "Rock", null], ["Paper", "Paper", null], ["Scissors", "Scissors", null],
  ];
  for (const [p1, p2, winner] of outcomes) {
    test(`${p1} vs ${p2} → ${winner === null ? "tie" : `player ${winner}`}`, () => {
      const game = new RPSGame();
      round(game, p1, p2);
      assert.equal(game.history[0].winner, winner);
      assert.deepEqual(game.scores, winner === null ? [0, 0] : winner === 0 ? [1, 0] : [0, 1]);
    });
  }

  test("accepts any capitalization and extra spaces", () => {
    const game = new RPSGame();
    assert.equal(game.makeMove(0, "  rOcK "), true);
    assert.equal(game.currentMoves[0], "Rock");
  });

  for (const bad of ["Lizard", "", "R", "Rocks"]) {
    test(`rejects "${bad}"`, () => {
      assert.equal(new RPSGame().makeMove(0, bad), false);
    });
  }

  test("a round only resolves once both players have moved", () => {
    const game = new RPSGame();
    game.makeMove(0, "Rock");
    assert.equal(game.history.length, 0);
    game.makeMove(1, "Paper");
    assert.equal(game.history.length, 1);
    assert.deepEqual(game.lastRoundMoves, ["Rock", "Paper"]);
  });

  test("tied rounds are replayed instead of counting toward best-of-3", () => {
    const game = new RPSGame();
    round(game, "Rock", "Rock");
    round(game, "Paper", "Paper");
    assert.equal(game.isGameOver(), false);
    round(game, "Rock", "Scissors");
    round(game, "Paper", "Rock");
    assert.equal(game.isGameOver(), true);
    assert.equal(game.getWinner(), 0);
  });

  test("first to 2 round wins takes the match", () => {
    const game = new RPSGame();
    round(game, "Rock", "Paper");
    assert.equal(game.isGameOver(), false);
    round(game, "Scissors", "Rock");
    assert.equal(game.isGameOver(), true);
    assert.equal(game.getWinner(), 1);
  });

  test("the match stops after 9 rounds of ties and is scored as a tie", () => {
    const game = new RPSGame();
    for (let i = 0; i < 9; i++) round(game, "Rock", "Rock");
    assert.equal(game.isGameOver(), true);
    assert.equal(game.getWinner(), null);
  });

  test("at the round cap, the player who is ahead wins", () => {
    const game = new RPSGame();
    round(game, "Rock", "Scissors");
    for (let i = 0; i < 8; i++) round(game, "Rock", "Rock");
    assert.equal(game.isGameOver(), true);
    assert.equal(game.getWinner(), 0);
  });
});
