import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { CARD_RANKS, CARD_SUITS, CARD_VALUES, createDeck, shuffleDeck } from "../../app/arena/games/cards";

describe("Deck of cards", () => {
  test("a new deck has 52 different cards", () => {
    const deck = createDeck();
    assert.equal(deck.length, 52);
    assert.equal(new Set(deck.map((c) => c.rank + c.suit)).size, 52);
  });

  test("each suit has all 13 ranks", () => {
    const deck = createDeck();
    for (const suit of CARD_SUITS) {
      assert.deepEqual(deck.filter((c) => c.suit === suit).map((c) => c.rank), CARD_RANKS);
    }
  });

  test("card values run from 2 up to Ace = 14", () => {
    assert.equal(CARD_VALUES["2"], 2);
    assert.equal(CARD_VALUES["10"], 10);
    assert.equal(CARD_VALUES.J, 11);
    assert.equal(CARD_VALUES.K, 13);
    assert.equal(CARD_VALUES.A, 14);
    for (const c of createDeck()) assert.equal(c.value, CARD_VALUES[c.rank]);
  });

  test("shuffling keeps the same 52 cards and leaves the original deck untouched", () => {
    const deck = createDeck();
    const before = deck.map((c) => c.rank + c.suit);
    const shuffled = shuffleDeck(deck);
    assert.deepEqual(deck.map((c) => c.rank + c.suit), before);
    assert.deepEqual(shuffled.map((c) => c.rank + c.suit).sort(), [...before].sort());
  });

  test("shuffling actually changes the order", () => {
    const original = createDeck().map((c) => c.rank + c.suit).join();
    // 20 shuffles all landing in the original order would be astronomically unlikely
    const changed = Array.from({ length: 20 }, () => shuffleDeck(createDeck()).map((c) => c.rank + c.suit).join())
      .some((order) => order !== original);
    assert.equal(changed, true);
  });
});
