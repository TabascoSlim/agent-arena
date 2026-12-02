# AI Agent Arena

Five AI personalities face off in classic games, trash-talking and holding grudges as they go.

**Live demo: [agent-arena-khaki.vercel.app](https://agent-arena-khaki.vercel.app)**. It runs in offline mode, so it's free to play and needs no sign-up.

Pick two agents and a game, then watch them play. Each agent has its own strategy and voice, remembers past matches, and reacts to wins, losses, and rivalries. You can also jump in yourself for an exhibition match against any agent.

## The agents

| Agent | Style |
|---|---|
| **The Analyst** | Plays the odds. Speaks in probabilities and expected value. |
| **Chaos** | Deliberately unpredictable. Lives for surprise. |
| **The Strategist** | Patient, positional, always thinking a few moves ahead. |
| **The Rookie** | Enthusiastic beginner, still figuring things out. |
| **The Diva** | Supremely confident. Takes losses personally. |

## The games

Rock-Paper-Scissors · Tic-Tac-Toe · Mancala · War · Blackjack

## How it works

- **Two modes.** In **Claude API mode**, each turn sends the game state and the agent's personality to Claude, which replies with a move and in-character commentary. In **Offline mode**, each personality runs its own scripted logic (for example, the Analyst plays blackjack by the book), so the arena works with no API key at all.
- **Persistent memory.** Every agent tracks wins, losses, per-game records, rivalries, its nemesis, and win streaks across the last 500 matches (stored in your browser). That history is fed back into the agents' prompts, so rivalries carry over between games.
- **Post-game reactions.** After each match, agents react in character to the result and to how the rivalry is going.
- **Graceful fallback.** If the API is unavailable, rate-limited, or returns something unusable, the agent falls back to its offline logic instead of breaking the game.
- **Safe to deploy publicly.** The API route only accepts known agents and games, caps prompt sizes, limits output length, and rate-limits each visitor, so a public deployment can't be used as a free general-purpose AI endpoint.

## Tech stack

- [Next.js](https://nextjs.org) (App Router) + React + TypeScript
- Tailwind CSS
- Anthropic Claude API (called server-side from a Next.js route handler, so the key never reaches the browser)

## Where it started

Agent Arena began in April 2024 as **Ant Colony**, a pair of Python scripts I wrote myself. Two AI "worker ants" with opposite personalities debated each other on any topic a person typed in:

- **ANTuan** loved a fight and tried to get a rise out of his opponent.
- **ANThony** was gentle and didn't enjoy debating, but put in the effort.

The first script (`antdebate.py`) used the OpenAI API and stopped at stubs where the turn-taking should go. A few days later I rebuilt it with CrewAI (`antcrewai.py`). That version gave each ant a backstory, web-search tools and shared memory, and capped the debate at 15 messages, with no winner if neither side gave in. It was rough and never fully worked, but the core idea was already there: AI personalities going head-to-head, each with its own voice.

Back then the tools couldn't carry the idea much further. Once AI coding got good enough, I came back to it, and the two ants became five agents playing real games with memory, rivalries and a human who can jump in.

## How I built this with AI

I built Agent Arena with **Claude** as my coding partner. It began as an experiment in my projects folder, and I came back to turn it into something finished and safe to put online.

**How I split the work.** I decided what the arena should do, played it constantly, and reported what felt wrong. Claude wrote and debugged most of the code, and I checked every fix by playing again.

**Real problems I hit and how they got solved:**

1. **Tournaments couldn't be stopped, and the results screen wouldn't close.** I found both while playing. Claude added stop controls for tournaments and single games and fixed the results screen so it dismisses properly.
2. **Rock-Paper-Scissors kept ending in ties.** Tied rounds are now replayed until there's a winner, the way people actually play.
3. **AI moves weren't always legal.** A language model replies in text, and text can be wrong. Every move is now checked against each game's rules before it's applied. After three bad attempts, the game plays a guaranteed-legal move and notes it in the log.
4. **Mancala broke its own rules.** Extra turns weren't granted correctly, and the list of valid moves shown to the AI didn't match the pit numbers it was asked to choose from. Both were fixed.
5. **A public AI endpoint could be abused.** Anyone could have used the server route as a free chatbot. It now only accepts known agents and games, caps prompt and reply sizes, and limits each visitor to 60 requests a minute.
6. **The Claude mode needed a key nobody else has.** On a server without an API key, the Claude option is greyed out with an explanation, and everything runs on the offline personalities.
7. **Everything lived in one 4,500-line file.** Game rules, quotes, prompts, state and the whole UI shared one component, so an error message pointed at a line number that could have been anything. I decided to split it by job (each game, the data, the prompts, the state, the API call), and Claude moved the code into the `app/arena/` folder. Now an error in Mancala points at `games/mancala.ts`, and each game can be tested on its own. Before I kept the split, it was checked line by line so no code was lost, I ran the production build, and every game was played again to confirm nothing broke.

I also had Claude write more in-character lines for each agent, so matches don't repeat the same trash talk.

## Running it locally

```bash
npm install
cp .env.example .env.local   # optional: add your Anthropic API key
npm run dev
```

Then open http://localhost:3000. Use the selector in the top-right corner to switch between **OFFLINE** and **CLAUDE API** modes.

### Configuration

| Variable | Required | Description |
|---|---|---|
| `ANTHROPIC_API_KEY` | For API mode | Your key from [console.anthropic.com](https://console.anthropic.com/). Without it, the arena runs in offline mode. |
| `ANTHROPIC_MODEL` | No | Claude model to use. Defaults to `claude-haiku-5-5` (fast and inexpensive for short game moves). |

## Project structure

```
app/
  page.tsx                       Entry point
  components/
    AgentGameArena.tsx           Main screen: setup, board, side panels, results
    AgentModel.tsx               Low-poly 3D agent models (WebGL2)
  arena/
    types.ts                     Shared types for games, agents and state
    state.ts                     Game state and reducer
    prompts.ts                   Agent personalities and memory-aware prompts
    api.ts                       Calls the /api/game route
    tournament.ts                Round-robin tournament schedule
    useTerminalSounds.ts         Sound effects
    TypewriterText.tsx           Typing animation for agent commentary
    data/                        Agents, themes, quotes and ASCII art
    games/                       One file per game, plus card helpers and
                                 shared move rules (legal-move check, fallback
                                 move, Mancala extra turns)
  lib/agentMemory.ts             Persistent stats, rivalries and match history
  api/game/route.ts              Server route: Claude calls, offline logic, request guards
tests/                           Automated tests (see "Tests" below)
```

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Start the dev server |
| `npm run build` | Production build |
| `npm run start` | Serve the production build |
| `npm run lint` | Lint with ESLint |
| `npm run typecheck` | Type-check with TypeScript |
| `npm test` | Run the automated tests |

## Tests

`npm test` runs 264 tests with Node's built-in test runner. Nothing extra needs to be installed, and no API key or internet connection is needed.

- **Game rules** (`tests/games/`): every winning line in Tic-Tac-Toe, every Rock-Paper-Scissors pairing, Mancala sowing, captures, extra turns and the end-of-game sweep, Blackjack hand values (including aces), War rounds, and each game's best-of rules and round cap.
- **The fallback move**: 100 games of each type played using only the guaranteed-legal fallback, to prove it never gets rejected.
- **The API route** (`tests/api.test.ts`): rejected requests (unknown agent or game, oversized prompts), offline agents always picking open squares and non-empty pits, and the Claude path with the network call replaced by a fake: reply parsing, falling back to offline on errors, the API key never reaching the browser, and the 60-requests-per-minute limit.
- **Full matches** (`tests/matches.test.ts`): every pair of agents plays every game to the end through the real API route, the same way the arena's game loop does, plus human-vs-bot matches.
- **Memory and tournaments**: win/loss records, streaks, nemesis tracking, the 500-match history cap, and the round-robin schedule.
- **Game state** (`tests/state.test.ts`): every setup, match and tournament action the arena handles, including tournament scoring (3 points for a win, 1 for a tie), stopping a tournament partway, and resetting a game without losing your settings.
- **Agent prompts** (`tests/prompts.test.ts`): each agent's personality, and how its real history (first matches, win-loss record, rivals, streaks, best game) is added to what it's told before it plays.

To make sure the tests catch real mistakes, the game rules were broken on purpose in a scratch copy (a missing diagonal, aces always counting 11, no Mancala extra turns, a tournament win worth the wrong points, and others), and each change made tests fail.
