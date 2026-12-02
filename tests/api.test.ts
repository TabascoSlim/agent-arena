// The /api/game route: input checks, offline agent moves, and the Claude API path
// (with the network call replaced by a fake, so no API key or internet is needed).
import { afterEach, before, describe, mock, test } from "node:test";
import assert from "node:assert/strict";
import { GET } from "../app/api/game/route";
import { callRoute, silenceConsole } from "./support/helpers";
import { TTTGame } from "../app/arena/games/ttt";
import { MancalaGame } from "../app/arena/games/mancala";
import { AGENTS } from "../app/arena/data/config";

const AGENT_IDS = Object.keys(AGENTS);
const GAMES = ["rps", "ttt", "mancala", "war", "blackjack"];
const agent = AGENTS.analyst;

before(silenceConsole);

describe("API input checks", () => {
  test("health check reports the server is up", async () => {
    const data = await (await GET()).json();
    assert.equal(data.status, "ok");
    assert.equal(typeof data.claudeAvailable, "boolean");
  });

  test("an unknown agent is rejected with 400", async () => {
    const { status, data } = await callRoute({ agentId: "hacker", gameType: "rps" });
    assert.equal(status, 400);
    assert.equal(data.source, "error");
  });

  test("an unknown game is rejected with 400", async () => {
    const { status } = await callRoute({ agentId: "diva", gameType: "chess" });
    assert.equal(status, 400);
  });

  test("prompts that aren't text are rejected with 400", async () => {
    const { status } = await callRoute({ agentId: "diva", gameType: "rps", userPrompt: { x: 1 } });
    assert.equal(status, 400);
  });

  test("an oversized system prompt is rejected with 413", async () => {
    const { status } = await callRoute({ agentId: "diva", gameType: "rps", systemPrompt: "x".repeat(12001) });
    assert.equal(status, 413);
  });

  test("an oversized move prompt is rejected with 413", async () => {
    const { status } = await callRoute({ agentId: "diva", gameType: "rps", userPrompt: "x".repeat(6001) });
    assert.equal(status, 413);
  });

  test("prompts right at the size limits are accepted", async () => {
    const { status } = await callRoute({ agentId: "diva", gameType: "rps", systemPrompt: "x".repeat(12000), userPrompt: "x".repeat(6000) });
    assert.equal(status, 200);
  });

  test("a bad temperature doesn't break the request", async () => {
    const { status } = await callRoute({ agentId: "diva", gameType: "rps", temperature: "hot" });
    assert.equal(status, 200);
  });
});

describe("Offline agents make legal moves", () => {
  for (const agentId of AGENT_IDS) {
    test(`${agentId}: every game returns a move and in-character commentary`, async () => {
      for (const gameType of GAMES) {
        const { status, data } = await callRoute({ agentId, gameType });
        assert.equal(status, 200);
        assert.equal(data.source, "offline");
        assert.ok(data.move, `${gameType} move`);
        assert.ok(data.commentary.length > 0);
        assert.doesNotMatch(data.commentary, /\{(move|pit|total)\}/, "placeholders must be filled in");
      }
    });

    test(`${agentId}: Tic-Tac-Toe picks are always open squares (200 random boards)`, async () => {
      for (let i = 0; i < 200; i++) {
        const game = new TTTGame();
        const filled = Math.floor(Math.random() * 8);
        for (let k = 0; k < filled; k++) {
          const open = game.getAvailableMoves();
          game.makeMove(k % 2, open[Math.floor(Math.random() * open.length)]);
        }
        const { data } = await callRoute({ agentId, gameType: "ttt", userPrompt: game.buildPrompt(0, agent, agent, []) });
        assert.ok(game.getAvailableMoves().includes(Number(data.move)), `square ${data.move} isn't open`);
      }
    });

    test(`${agentId}: Mancala picks are always non-empty pits (200 random boards)`, async () => {
      for (let i = 0; i < 200; i++) {
        const game = new MancalaGame();
        const player = i % 2;
        for (const pit of game.getPlayerPits(player)) game.board[pit] = Math.random() < 0.5 ? 0 : 3;
        game.board[game.getPlayerPits(player)[i % 6]] = 2; // at least one legal pit
        const { data } = await callRoute({ agentId, gameType: "mancala", userPrompt: game.buildPrompt(player, agent, agent, []) });
        assert.equal(game.makeMove(player, data.move), true, `pit ${data.move} was illegal`);
      }
    });
  }

  for (const agentId of ["analyst", "strategist", "diva"]) {
    test(`${agentId} plays Blackjack by the book: hit on 16 or less, stand on 17+`, async () => {
      for (const total of [4, 12, 16]) {
        const { data } = await callRoute({ agentId, gameType: "blackjack", userPrompt: `YOUR HAND: x (Total: ${total})` });
        assert.equal(data.move, "Hit", `at ${total}`);
      }
      for (const total of [17, 20, 21]) {
        const { data } = await callRoute({ agentId, gameType: "blackjack", userPrompt: `YOUR HAND: x (Total: ${total})` });
        assert.equal(data.move, "Stand", `at ${total}`);
      }
    });
  }

  test("the Chaos Agent never hits after busting", async () => {
    for (let i = 0; i < 50; i++) {
      const { data } = await callRoute({ agentId: "chaos", gameType: "blackjack", userPrompt: "(Total: 24)" });
      assert.equal(data.move, "Stand");
    }
  });

  test("War moves are always Draw", async () => {
    for (const agentId of AGENT_IDS) {
      assert.equal((await callRoute({ agentId, gameType: "war" })).data.move, "Draw");
    }
  });

  test("post-game requests get a reaction, not a move", async () => {
    for (const result of ["You WON", "You LOST", "It was a tie"]) {
      const { data } = await callRoute({ agentId: "diva", gameType: "rps", userPrompt: `${result}. POST_GAME:` });
      assert.equal(data.move, "");
      assert.ok(data.commentary.length > 0);
    }
  });
});

describe("Claude API path", () => {
  const savedKey = process.env.ANTHROPIC_API_KEY;
  afterEach(() => {
    mock.restoreAll();
    silenceConsole();
    if (savedKey === undefined) delete process.env.ANTHROPIC_API_KEY;
    else process.env.ANTHROPIC_API_KEY = savedKey;
  });

  // Replace the network call to Anthropic with a canned reply
  const fakeClaude = (text: string, ok = true) => {
    process.env.ANTHROPIC_API_KEY = "test-key-not-real";
    return mock.method(globalThis, "fetch", async () =>
      new Response(JSON.stringify({ content: [{ type: "text", text }] }), { status: ok ? 200 : 500 }));
  };
  let ip = 0;
  const ask = (userPrompt = "", gameType = "rps") =>
    callRoute({ agentId: "analyst", gameType, userPrompt, apiProvider: "claude" }, { "x-forwarded-for": `10.0.0.${++ip}` });

  test("without an API key, Claude mode falls back to offline", async () => {
    delete process.env.ANTHROPIC_API_KEY;
    const { data } = await ask();
    assert.equal(data.source, "offline");
  });

  test("a normal reply is parsed into a move and commentary", async () => {
    fakeClaude("MOVE: Paper\nCOMMENTARY: Calculated.");
    const { data } = await ask();
    assert.deepEqual(data, { move: "Paper", commentary: "Calculated.", source: "api" });
  });

  test("markdown formatting around the move is ignored", async () => {
    fakeClaude("MOVE: **Rock**\nCOMMENTARY: `Solid.`");
    assert.equal((await ask()).data.move, "Rock");
  });

  test('"Pit 3" and "[5]" style replies are understood', async () => {
    fakeClaude("MOVE: Pit 3\nCOMMENTARY: ok");
    assert.equal((await ask("", "mancala")).data.move, "3");
    mock.restoreAll();
    silenceConsole();
    fakeClaude("MOVE: [5]\nCOMMENTARY: ok");
    assert.equal((await ask("", "ttt")).data.move, "5");
  });

  test("the API key is sent to Anthropic but never returned to the browser", async () => {
    const fetchMock = fakeClaude("MOVE: Rock\nCOMMENTARY: hi");
    const { data } = await ask();
    const [url, init] = fetchMock.mock.calls[0].arguments as [string, RequestInit];
    assert.equal(url, "https://api.anthropic.com/v1/messages");
    assert.equal((init.headers as Record<string, string>)["x-api-key"], "test-key-not-real");
    assert.doesNotMatch(JSON.stringify(data), /test-key-not-real/);
  });

  test("a reply with no move falls back to a legal offline move", async () => {
    fakeClaude("I refuse to play.");
    const { data } = await ask();
    assert.equal(data.source, "offline");
    assert.ok(["Rock", "Paper", "Scissors"].includes(data.move));
  });

  test("an Anthropic error falls back to offline instead of failing the request", async () => {
    fakeClaude("", false);
    const { status, data } = await ask();
    assert.equal(status, 200);
    assert.equal(data.source, "offline");
  });

  test("a network failure falls back to offline", async () => {
    process.env.ANTHROPIC_API_KEY = "test-key-not-real";
    mock.method(globalThis, "fetch", async () => { throw new Error("network down"); });
    assert.equal((await ask()).data.source, "offline");
  });

  test("after 60 requests in a minute, one visitor is switched to offline mode", async () => {
    const fetchMock = fakeClaude("MOVE: Rock\nCOMMENTARY: hi");
    const visitor = { "x-forwarded-for": "203.0.113.7" };
    for (let i = 0; i < 60; i++) {
      const { data } = await callRoute({ agentId: "analyst", gameType: "rps", apiProvider: "claude" }, visitor);
      assert.equal(data.source, "api", `request ${i + 1}`);
    }
    const { data } = await callRoute({ agentId: "analyst", gameType: "rps", apiProvider: "claude" }, visitor);
    assert.equal(data.source, "offline");
    assert.equal(fetchMock.mock.callCount(), 60, "the 61st request must not reach Anthropic");
  });

  test("the rate limit is per visitor", async () => {
    fakeClaude("MOVE: Rock\nCOMMENTARY: hi");
    const { data } = await callRoute({ agentId: "analyst", gameType: "rps", apiProvider: "claude" }, { "x-forwarded-for": "198.51.100.1" });
    assert.equal(data.source, "api");
  });
});
