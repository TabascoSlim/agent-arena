import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { MancalaGame } from "../../app/arena/games/mancala";
import { nextPlayerAfter } from "../../app/arena/games/moves";

// Board indexes: 0-5 = player 0's pits, 6 = player 0's store,
//                7-12 = player 1's pits, 13 = player 1's store
const total = (game: MancalaGame) => game.board.reduce((a, b) => a + b, 0);

describe("Mancala rules", () => {
  test("starts with 4 stones in each of the 12 pits and empty stores", () => {
    const game = new MancalaGame();
    assert.deepEqual(game.board, [4, 4, 4, 4, 4, 4, 0, 4, 4, 4, 4, 4, 4, 0]);
    assert.equal(total(game), 48);
  });

  test("sowing drops one stone in each following pit", () => {
    const game = new MancalaGame();
    assert.equal(game.makeMove(0, "1"), true);
    assert.deepEqual(game.board.slice(0, 7), [0, 5, 5, 5, 5, 4, 0]);
  });

  test("player 0: last stone in own store earns an extra turn", () => {
    const game = new MancalaGame();
    assert.equal(game.makeMove(0, "3"), true); // pit 3 has 4 stones: pits 4, 5, 6, then the store
    assert.equal(game.board[6], 1);
    assert.equal(game.lastMove?.extraTurn, true);
    assert.equal(game.currentPlayer, 0);
    assert.equal(nextPlayerAfter(game, 0), 0);
  });

  test("player 1: pits are numbered 1-6 from their own side, and the store gives an extra turn", () => {
    const game = new MancalaGame();
    assert.equal(game.makeMove(1, "3"), true); // board index 9
    assert.equal(game.board[9], 0);
    assert.equal(game.board[13], 1);
    assert.equal(nextPlayerAfter(game, 1), 1);
  });

  test("a move that doesn't end in the store passes the turn", () => {
    const game = new MancalaGame();
    game.makeMove(0, "1");
    assert.equal(game.lastMove?.extraTurn, false);
    assert.equal(game.currentPlayer, 1);
    assert.equal(nextPlayerAfter(game, 0), 1);
  });

  test("sowing skips the opponent's store", () => {
    const game = new MancalaGame();
    game.board = [0, 0, 0, 0, 0, 10, 0, 0, 0, 0, 0, 0, 0, 0];
    game.board[12] = 1; // keep player 1's side non-empty so the game doesn't end
    game.makeMove(0, "6");
    assert.equal(game.board[13], 0, "player 1's store must not receive player 0's stones");
    assert.equal(total(game), 11);
  });

  test("landing in an empty pit on your side captures the opposite pit", () => {
    const game = new MancalaGame();
    game.board = [1, 0, 0, 0, 0, 2, 0, 3, 3, 3, 3, 5, 3, 0];
    // Pit 1 (index 0) has 1 stone; it lands in empty index 1. Opposite of index 1 is index 11 (5 stones).
    game.makeMove(0, "1");
    assert.equal(game.board[1], 0);
    assert.equal(game.board[11], 0);
    assert.equal(game.board[6], 6, "5 captured + the capturing stone");
    assert.equal(game.moveHistory.at(-1)?.captured, 6);
  });

  test("no capture when the opposite pit is empty", () => {
    const game = new MancalaGame();
    game.board = [1, 0, 0, 0, 0, 2, 0, 3, 3, 3, 3, 0, 3, 0];
    game.makeMove(0, "1");
    assert.equal(game.board[1], 1);
    assert.equal(game.board[6], 0);
  });

  for (const bad of ["0", "7", "abc", ""]) {
    test(`rejects pit "${bad}"`, () => {
      const game = new MancalaGame();
      const before = [...game.board];
      assert.equal(game.makeMove(0, bad), false);
      assert.deepEqual(game.board, before);
    });
  }

  test("rejects an empty pit", () => {
    const game = new MancalaGame();
    game.board[0] = 0;
    assert.equal(game.makeMove(0, "1"), false);
  });

  test("rejects a raw board index from the other player's side", () => {
    assert.equal(new MancalaGame().makeMove(0, 9), false);
  });

  test("valid moves list only non-empty pits", () => {
    const game = new MancalaGame();
    game.board[1] = 0;
    game.board[4] = 0;
    assert.deepEqual(game.getValidMoves(0), [0, 2, 3, 5]);
  });

  test("when one side runs out, the other side's stones go to that player's store", () => {
    const game = new MancalaGame();
    game.board = [0, 0, 0, 0, 0, 1, 20, 2, 3, 0, 0, 0, 0, 22];
    game.makeMove(0, "6"); // last stone into the store; player 0's side is now empty
    assert.equal(game.isGameOver(), true);
    assert.deepEqual(game.board.slice(7, 13), [0, 0, 0, 0, 0, 0]);
    assert.equal(game.board[13], 27);
    assert.equal(game.board[6], 21);
    assert.equal(game.getWinner(), 1);
  });

  test("equal stores at the end is a tie", () => {
    const game = new MancalaGame();
    game.board = [0, 0, 0, 0, 0, 0, 24, 0, 0, 0, 0, 0, 0, 24];
    assert.equal(game.isGameOver(), true);
    assert.equal(game.getWinner(), null);
  });

  test("no winner is reported while the game is still going", () => {
    assert.equal(new MancalaGame().getWinner(), null);
  });

  test("stones are never created or lost over 200 random games", () => {
    for (let g = 0; g < 200; g++) {
      const game = new MancalaGame();
      let player = 0;
      for (let turn = 0; turn < 500 && !game.isGameOver(); turn++) {
        const pits = game.getValidMoves(player);
        const pit = pits[Math.floor(Math.random() * pits.length)];
        assert.equal(game.makeMove(player, pit), true);
        assert.equal(total(game), 48);
        player = nextPlayerAfter(game, player);
      }
      assert.equal(game.isGameOver(), true, "every game should finish");
    }
  });
});
