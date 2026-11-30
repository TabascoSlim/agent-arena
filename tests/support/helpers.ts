// Small helpers shared by the test files.
import { mock } from "node:test";
import { CARD_VALUES, type Card } from "../../app/arena/games/cards";
import { POST } from "../../app/api/game/route";

// Build a specific card, e.g. card("A") or card("10", "♥")
export const card = (rank: string, suit = "♠"): Card => ({ rank, suit, value: CARD_VALUES[rank] });

// The API route logs every request; keep test output readable.
export const silenceConsole = () => {
  mock.method(console, "log", () => {});
  mock.method(console, "error", () => {});
};

export type MoveRequest = {
  agentId: string;
  gameType: string;
  systemPrompt?: unknown;
  userPrompt?: unknown;
  temperature?: unknown;
  apiProvider?: string;
};

// Call the real /api/game POST handler the way the browser does
export const callRoute = async (body: MoveRequest, headers: Record<string, string> = {}) => {
  const request = new Request("http://localhost/api/game", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify({ systemPrompt: "", userPrompt: "", temperature: 0.7, ...body }),
  });
  // The handler only uses standard Request features (json, headers), so a plain Request works
  const response = await POST(request as never);
  return { status: response.status, data: await response.json() };
};
