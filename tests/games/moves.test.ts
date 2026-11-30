// The shared move rules: applying a move, the guaranteed-legal fallback after 3 bad tries,
// and who moves next.
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { applyMove, getFallbackMove, nextPlayerAfter, type AnyGame } from "../../app/arena/games/moves";
import { RPSGame } from "../../app/arena/games/rps";
import { TTTGame } from "../../app/arena/games/ttt";
import { MancalaGame } from "../../app/arena/games/mancala";
import { WarGame } from "../../app/arena/games/war";
import { BlackjackGame } from "../../app/arena/games/blackjack";

const makers: Record<string, () => AnyGame> = {
  rps: () => new RPSGame(),
  ttt: () => new TTTGame(),
  mancala: () => new MancalaGame(),
  war: () => new WarGame(),
  blackjack: () => new BlackjackGame(),
};

describe("Fallback move (used after 3 illegal AI replies)", () => {
  for (const [name, make] of Object.entries(makers)) {
    test(`${name}: the fallback is always legal, all the way through 100 games`, () => {
      for (let g = 0; g < 100; g++) {
        const game = make();
        let player = 0;
        for (let turn = 0; turn < 500 && !game.isGameOver(); turn++) {
          if (game instanceof BlackjackGame && game.playerStood[player]) { player = 1 - player; continue; }
          const move = getFallbackMove(game, player);
          assert.equal(applyMove(game, player, move), true, `fallback "${move}" was rejected`);
          player = nextPlayerAfter(game, player);
        }
        assert.equal(game.isGameOver(), true, "the game should finish using only fallback moves");
      }
    });
  }

  test("Tic-Tac-Toe fallback picks an open square on a nearly full board", () => {
    const game = new TTTGame();
    for (const [p, sq] of [[0, 1], [1, 2], [0, 3], [1, 5], [0, 4], [1, 6], [0, 8], [1, 7]] as const) game.makeMove(p, sq);
    assert.equal(getFallbackMove(game, 0), "9");
  });

  test("Mancala fallback for player 1 is numbered 1-6 from their own side", () => {
    const game = new MancalaGame();
    game.board = [4, 4, 4, 4, 4, 4, 0, 0, 0, 0, 0, 0, 5, 0];
    assert.equal(getFallbackMove(game, 1), "6");
  });
});

describe("Turn order", () => {
  test("players alternate in games without extra turns", () => {
    for (const make of [makers.rps, makers.ttt, makers.war, makers.blackjack]) {
      const game = make();
      assert.equal(nextPlayerAfter(game, 0), 1);
      assert.equal(nextPlayerAfter(game, 1), 0);
    }
  });

  test("Mancala keeps the same player after an extra turn", () => {
    const game = new MancalaGame();
    game.makeMove(0, "3");
    assert.equal(nextPlayerAfter(game, 0), 0);
  });

  test("Mancala's extra turn only applies to the player who earned it", () => {
    const game = new MancalaGame();
    game.makeMove(0, "3");
    assert.equal(nextPlayerAfter(game, 1), 0);
  });
});
