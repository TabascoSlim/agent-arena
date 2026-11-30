// Full matches, played the same way the arena's game loop plays them:
// build the prompt → ask /api/game for a move → check it against the rules → apply it
// (up to 3 tries, then the guaranteed-legal fallback) → work out who moves next.
import { before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { applyMove, getFallbackMove, nextPlayerAfter, type AnyGame } from "../app/arena/games/moves";
import { RPSGame } from "../app/arena/games/rps";
import { TTTGame } from "../app/arena/games/ttt";
import { MancalaGame } from "../app/arena/games/mancala";
import { WarGame } from "../app/arena/games/war";
import { BlackjackGame } from "../app/arena/games/blackjack";
import { AGENTS } from "../app/arena/data/config";
import type { AgentId, GameType } from "../app/arena/types";
import { callRoute, silenceConsole } from "./support/helpers";

before(silenceConsole);

const GAMES: Record<GameType, () => AnyGame> = {
  rps: () => new RPSGame(),
  ttt: () => new TTTGame(),
  mancala: () => new MancalaGame(),
  war: () => new WarGame(),
  blackjack: () => new BlackjackGame(),
};
const IDS = Object.keys(AGENTS) as AgentId[];
const PAIRS = IDS.flatMap((a, i) => IDS.slice(i + 1).map((b) => [a, b] as const));

type Result = { winner: number | null; turns: number; illegal: number; fallbacks: number };

// seats[p] is the agent in seat p, or "human" for a player picking random legal moves
async function playMatch(gameType: GameType, seats: [AgentId | "human", AgentId]): Promise<Result> {
  const game = GAMES[gameType]();
  let player = 0, turns = 0, illegal = 0, fallbacks = 0;

  while (!game.isGameOver()) {
    assert.ok(++turns < 1000, "the match should not run forever");
    if (game instanceof BlackjackGame && game.playerStood[player]) { player = 1 - player; continue; }

    const seat = seats[player];
    if (seat === "human") {
      assert.equal(applyMove(game, player, getFallbackMove(game, player)), true);
    } else {
      let moved = false;
      for (let attempt = 0; attempt < 3 && !moved; attempt++) {
        const opponent = seats[1 - player] === "human" ? AGENTS.analyst : AGENTS[seats[1 - player] as AgentId];
        const userPrompt = (game as TTTGame).buildPrompt(player, AGENTS[seat], opponent, []);
        const { status, data } = await callRoute({ agentId: seat, gameType, userPrompt });
        assert.equal(status, 200);
        moved = applyMove(game, player, data.move);
        if (!moved) illegal++;
      }
      if (!moved) {
        fallbacks++;
        assert.equal(applyMove(game, player, getFallbackMove(game, player)), true);
      }
    }
    player = nextPlayerAfter(game, player);
  }
  return { winner: game.getWinner(), turns, illegal, fallbacks };
}

// Check the reported winner against the game's own final state
function checkWinner(gameType: GameType, game: AnyGame, winner: number | null) {
  if (game instanceof MancalaGame) {
    const [a, b] = [game.board[6], game.board[13]];
    assert.equal(winner, a > b ? 0 : b > a ? 1 : null);
    assert.equal(a + b, 48, "all stones end up in the stores");
  } else if (game instanceof TTTGame) {
    assert.equal(winner, game.checkWinner());
  } else {
    const [a, b] = (game as RPSGame).scores;
    const target = gameType === "war" ? 3 : 2;
    if (winner !== null) assert.equal([a, b][winner] >= target || [a, b][winner] > [a, b][1 - winner], true);
  }
}

for (const gameType of Object.keys(GAMES) as GameType[]) {
  describe(`Full ${gameType} matches`, () => {
    for (const [a, b] of PAIRS) {
      test(`${a} vs ${b}: plays to the end with only legal moves`, async () => {
        const result = await playMatch(gameType, [a, b]);
        assert.equal(result.illegal, 0, "offline agents should never need a retry");
        assert.equal(result.fallbacks, 0);
        assert.ok([0, 1, null].includes(result.winner));
      });
    }

    test("human vs bot: plays to the end for every bot", async () => {
      for (const bot of IDS) {
        const result = await playMatch(gameType, ["human", bot]);
        assert.equal(result.fallbacks, 0);
      }
    });

    test("the declared winner matches the final board or score (25 matches)", async () => {
      for (let i = 0; i < 25; i++) {
        const game = GAMES[gameType]();
        let player = 0;
        while (!game.isGameOver()) {
          if (game instanceof BlackjackGame && game.playerStood[player]) { player = 1 - player; continue; }
          applyMove(game, player, getFallbackMove(game, player));
          player = nextPlayerAfter(game, player);
        }
        checkWinner(gameType, game, game.getWinner());
      }
    });
  });
}
