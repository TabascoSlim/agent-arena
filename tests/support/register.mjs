// Lets Node's built-in test runner load the app's TypeScript files directly.
// Used by `npm test` via `node --import ./tests/support/register.mjs --test ...`.
import { register } from "node:module";

register("./ts-hooks.mjs", import.meta.url);
