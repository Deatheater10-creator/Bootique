# Baseline

Recorded in task 1.1 (Node v24.22.0).

| Check | Before tooling | After tooling |
|---|---|---|
| `npm test` | 32 tests, 32 pass, 0 fail | 32 tests, 32 pass, 0 fail |
| `npm run build` | Succeeded (vite, built in about 2.7 s) | Succeeded (vite, built in about 2.5 s) |

The untested partial edits in `materials.js`, `paint.js` and `renderer.js` did not break any existing test.

Tooling added: `fast-check` and `jsdom` in `devDependencies`; `tests/helpers/{register,css-loader,dom}.mjs`; `test` script now runs `node --import ./tests/helpers/register.mjs --test "tests/**/*.test.js"`.
