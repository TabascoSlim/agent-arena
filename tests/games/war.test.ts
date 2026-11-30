import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { WarGame } from "../../app/arena/games/war";
import { card } from "../support/helpers";

// Put chosen cards on top of each player's deck so the round is predictable
const stack = (game: WarGame, p1: string[], p2: string[]) => {
  game.decks = [p1.map((r) => card(r)), p2.map((r) => card(r, "♥"))];
};
const flip = (game: WarGame) => {
  assert.equal(game.makeMove(0, "Draw"), true);
  assert.equal(game.makeMove(1, "Draw"), true);
};

describe("War rules", () => {
  test("the deck is split 26 and 26 with no card in both halves", () => {
    const game = new WarGame();
    assert.equal(game.decks[0].length, 26);
    assert.equal(game.decks[1].length, 26);
    const all = [...game.decks[0], ...game.decks[1]].map((c) => c.rank + c.suit);
    assert.equal(new Set(all).size, 52);
  });

  test("the only legal move is Draw (any capitalization)", () => {
    const game = new WarGame();
    assert.equal(game.makeMove(0, "Hit"), false);
    assert.equal(game.makeMove(0, "draw"), true);
  });

  test("the higher card wins the round", () => {
    const game = new WarGame();
    stack(game, ["K"], ["4"]);
    flip(game);
    assert.deepEqual(game.scores, [1, 0]);
    assert.equal(game.history[0].winner, 0);
  });

  test("Ace beats King", () => {
    const game = new WarGame();
    stack(game, ["K"], ["A"]);
    flip(game);
    assert.deepEqual(game.scores, [0, 1]);
  });

  test("equal ranks are a tie and score nothing", () => {
    const game = new WarGame();
    stack(game, ["7"], ["7"]);
    flip(game);
    assert.deepEqual(game.scores, [0, 0]);
    assert.equal(game.history[0].winner, null);
  });

  test("first to 3 round wins takes the match", () => {
    const game = new WarGame();
    stack(game, ["A", "2", "A", "A"], ["2", "A", "2", "2"]);
    for (let i = 0; i < 3; i++) flip(game);
    assert.equal(game.isGameOver(), false);
    flip(game);
    assert.equal(game.isGameOver(), true);
    assert.equal(game.getWinner(), 0);
  });

  test("the match stops after 13 rounds, scored by who is ahead", () => {
    const game = new WarGame();
    stack(game, ["A", ...Array(12).fill("5")], ["2", ...Array(12).fill("5")]);
    for (let i = 0; i < 13; i++) flip(game);
    assert.equal(game.isGameOver(), true);
    assert.equal(game.getWinner(), 0);
  });

  test("drawing from an empty deck is refused instead of crashing", () => {
    const game = new WarGame();
    game.decks = [[], []];
    assert.equal(game.makeMove(0, "Draw"), false);
  });
});
