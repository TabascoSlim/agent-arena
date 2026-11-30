import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { TTTGame } from "../../app/arena/games/ttt";
import { applyMove } from "../../app/arena/games/moves";

const play = (game: TTTGame, moves: Array<[number, number]>) => {
  for (const [player, square] of moves) assert.equal(game.makeMove(player, square), true, `square ${square}`);
};

describe("Tic-Tac-Toe rules", () => {
  test("starts with an empty board and all 9 squares available", () => {
    const game = new TTTGame();
    assert.deepEqual(game.getAvailableMoves(), [1, 2, 3, 4, 5, 6, 7, 8, 9]);
    assert.equal(game.isGameOver(), false);
    assert.equal(game.getWinner(), null);
  });

  test("player 0 places X and player 1 places O", () => {
    const game = new TTTGame();
    play(game, [[0, 1], [1, 2]]);
    assert.equal(game.board[0], "X");
    assert.equal(game.board[1], "O");
    assert.deepEqual(game.getAvailableMoves(), [3, 4, 5, 6, 7, 8, 9]);
  });

  test("rejects a square that is already taken", () => {
    const game = new TTTGame();
    play(game, [[0, 5]]);
    assert.equal(game.makeMove(1, 5), false);
    assert.equal(game.board[4], "X");
  });

  for (const square of [0, 10, -1]) {
    test(`rejects off-board square ${square}`, () => {
      assert.equal(new TTTGame().makeMove(0, square), false);
    });
  }

  test("applyMove rejects text that isn't a square number", () => {
    const game = new TTTGame();
    assert.equal(applyMove(game, 0, "center"), false);
    assert.equal(applyMove(game, 0, ""), false);
    assert.equal(applyMove(game, 0, "5"), true);
  });

  // All eight winning lines, for both players
  const lines = [[1, 2, 3], [4, 5, 6], [7, 8, 9], [1, 4, 7], [2, 5, 8], [3, 6, 9], [1, 5, 9], [3, 5, 7]];
  for (const line of lines) {
    for (const winner of [0, 1]) {
      test(`player ${winner} wins with line ${line.join("-")}`, () => {
        const game = new TTTGame();
        line.forEach((square) => { game.board[square - 1] = game.symbols[winner]; });
        assert.equal(game.getWinner(), winner);
        assert.equal(game.isGameOver(), true);
        assert.equal(game.isDraw(), false);
      });
    }
  }

  test("a full board with no line is a draw", () => {
    const game = new TTTGame();
    // X O X / X O O / O X X
    play(game, [[0, 1], [1, 2], [0, 3], [1, 5], [0, 4], [1, 6], [0, 8], [1, 7], [0, 9]]);
    assert.equal(game.getWinner(), null);
    assert.equal(game.isDraw(), true);
    assert.equal(game.isGameOver(), true);
  });

  test("the prompt lists exactly the open squares", () => {
    const game = new TTTGame();
    play(game, [[0, 5], [1, 1]]);
    const agent = { id: "analyst", name: "A", temperature: 0, color: "", description: "" } as const;
    assert.match(game.buildPrompt(0, agent, agent, []), /Available moves: 2, 3, 4, 6, 7, 8, 9/);
  });
});
