import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { BlackjackGame } from "../../app/arena/games/blackjack";
import { card } from "../support/helpers";

const hand = (...ranks: string[]) => ranks.map((r) => card(r));

// Give both players a known hand and a known deck to draw from
const setUp = (game: BlackjackGame, p1: string[], p2: string[], deck: string[] = []) => {
  game.hands = [hand(...p1), hand(...p2)];
  game.deck = hand(...deck, ...Array(20).fill("2"));
};

describe("Blackjack hand values", () => {
  const cases: Array<[string[], number]> = [
    [["10", "7"], 17],
    [["K", "Q"], 20],
    [["A", "K"], 21],
    [["A", "6"], 17],
    [["A", "A"], 12],
    [["A", "A", "9"], 21],
    [["A", "9", "5"], 15],
    [["K", "Q", "5"], 25],
    [["A", "A", "A", "A"], 14],
  ];
  for (const [ranks, value] of cases) {
    test(`${ranks.join(" + ")} = ${value}`, () => {
      assert.equal(new BlackjackGame().calculateHandValue(hand(...ranks)), value);
    });
  }
});

describe("Blackjack rules", () => {
  test("each player is dealt 2 cards to start", () => {
    const game = new BlackjackGame();
    assert.equal(game.hands[0].length, 2);
    assert.equal(game.hands[1].length, 2);
    assert.equal(game.deck.length, 48);
  });

  test("Hit draws one card", () => {
    const game = new BlackjackGame();
    setUp(game, ["2", "3"], ["10", "7"], ["4"]);
    assert.equal(game.makeMove(0, "Hit"), true);
    assert.equal(game.hands[0].length, 3);
    assert.equal(game.calculateHandValue(game.hands[0]), 9);
  });

  test("going over 21 busts the player and ends their turn", () => {
    const game = new BlackjackGame();
    setUp(game, ["K", "Q"], ["10", "7"], ["5"]);
    game.makeMove(0, "Hit");
    assert.equal(game.playerStood[0], true);
    assert.equal(game.makeMove(0, "Hit"), false);
  });

  test("a player who stands can't move again that round", () => {
    const game = new BlackjackGame();
    assert.equal(game.makeMove(0, "Stand"), true);
    assert.equal(game.makeMove(0, "Hit"), false);
    assert.equal(game.makeMove(0, "Stand"), false);
  });

  for (const bad of ["Double", "Split", "", "hit me"]) {
    test(`rejects "${bad}"`, () => {
      assert.equal(new BlackjackGame().makeMove(0, bad), false);
    });
  }

  test("accepts any capitalization", () => {
    assert.equal(new BlackjackGame().makeMove(0, "  STAND "), true);
  });

  const results: Array<[string, string[], string[], number | null]> = [
    ["higher total wins", ["10", "9"], ["10", "7"], 0],
    ["lower total loses", ["10", "6"], ["10", "8"], 1],
    ["equal totals push", ["10", "8"], ["9", "9"], null],
  ];
  for (const [name, p1, p2, winner] of results) {
    test(name, () => {
      const game = new BlackjackGame();
      setUp(game, p1, p2);
      game.makeMove(0, "Stand");
      game.makeMove(1, "Stand");
      assert.equal(game.history[0].winner, winner);
    });
  }

  test("busting loses even against a low hand", () => {
    const game = new BlackjackGame();
    setUp(game, ["K", "Q"], ["2", "3"], ["9"]);
    game.makeMove(0, "Hit"); // 29, bust
    game.makeMove(1, "Stand");
    assert.equal(game.history[0].winner, 1);
  });

  test("both players busting is a push", () => {
    const game = new BlackjackGame();
    setUp(game, ["K", "Q"], ["K", "J"], ["9", "9"]);
    game.makeMove(0, "Hit");
    game.makeMove(1, "Hit");
    assert.equal(game.history[0].winner, null);
    assert.deepEqual(game.scores, [0, 0]);
  });

  test("a new round deals fresh 2-card hands", () => {
    const game = new BlackjackGame();
    setUp(game, ["10", "9"], ["10", "7"]);
    game.makeMove(0, "Stand");
    game.makeMove(1, "Stand");
    assert.equal(game.round, 2);
    assert.equal(game.hands[0].length, 2);
    assert.deepEqual(game.playerStood, [false, false]);
  });

  test("first to 2 round wins takes the match", () => {
    const game = new BlackjackGame();
    for (let i = 0; i < 2; i++) {
      setUp(game, ["10", "9"], ["10", "7"]);
      game.makeMove(0, "Stand");
      game.makeMove(1, "Stand");
    }
    assert.equal(game.isGameOver(), true);
    assert.equal(game.getWinner(), 0);
  });

  test("the match stops after 9 pushes and is scored as a tie", () => {
    const game = new BlackjackGame();
    for (let i = 0; i < 9; i++) {
      setUp(game, ["10", "8"], ["9", "9"]);
      game.makeMove(0, "Stand");
      game.makeMove(1, "Stand");
    }
    assert.equal(game.isGameOver(), true);
    assert.equal(game.getWinner(), null);
  });

  test("the deck is reshuffled when it runs out mid-hand", () => {
    const game = new BlackjackGame();
    game.hands = [hand("2", "2"), hand("10", "7")];
    game.deck = [];
    assert.equal(game.makeMove(0, "Hit"), true);
    assert.equal(game.hands[0].length, 3);
    assert.equal(game.deck.length, 51);
  });

  test("the prompt shows the player's real total", () => {
    const game = new BlackjackGame();
    setUp(game, ["A", "6"], ["10", "7"]);
    const agent = { id: "analyst", name: "A", temperature: 0, color: "", description: "" } as const;
    assert.match(game.buildPrompt(0, agent, agent, []), /\(Total: 17\)/);
  });
});
