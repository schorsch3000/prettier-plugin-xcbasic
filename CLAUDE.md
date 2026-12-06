# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Prettier 3 plugin (ESM, no build step) that formats XC=BASIC (`.bas`) source files. Entire implementation lives in `src/index.mjs`; the only dependency is `prettier` (peer + dev).

## Commands

```bash
npm install           # required first: node_modules is not committed, tests import prettier
npm test              # fixture tests + idempotency check (test/run-tests.mjs)
npm run test:corpus   # idempotency over ../examples/**/*.bas (sibling dir must exist, else fails)
npm run test:all      # both
npx prettier --plugin ./src/index.mjs --parser xcbasic some.bas   # try formatter on a file
```

There is no per-test runner. To run a single fixture, temporarily trim the `fixturePairs` array in `test/run-tests.mjs`. Tests stop at the first failing fixture and print expected vs. actual.

## Architecture

- **Formatting happens in the parser, not the printer.** `parse()` calls `formatSource()` and returns `{ type: "Program", source }`; the printer just returns `node.source`. This is deliberate: Prettier's `--debug-check` compares the AST of the original vs. the formatted text, so both must parse to the same node. Don't move logic into the printer or introduce a real AST without preserving this property.
- **Line-based, regex/string-driven formatter** (no tokenizer/AST). `formatSource()` walks lines:
  - `ASM ... END ASM` blocks are passed through verbatim (only trailing whitespace trimmed).
  - Each line is split into an optional prefix (line number or `label:`) and a body. Lines with a prefix are never indented and don't affect indent level.
  - Body is split on `:` outside strings (`splitByColonOutsideStrings`), each statement normalized via `normalizeStatement` (REM handled specially so comment text is untouched; otherwise operator/comma spacing, keyword casing, keyword-string spacing), then rejoined with `" : "`.
  - Indentation is a simple counter driven by `shouldDedentBefore` / `shouldIndentAfter`, which look only at the **first statement** of the line, uppercased. Single-line `IF ... THEN stmt` does not indent; `DECLARE FUNCTION/SUB` is excluded. `ELSE` and `CASE` both dedent and re-indent. Only the block forms listed in those two functions are recognized (e.g. `WHILE`/`WEND`, `ELSEIF` are not) — extend both functions together to keep indent balanced.
  - `ASM` / `END ASM` are only detected when they are the entire trimmed line.
  - Blank lines are kept as-is (not collapsed).
- String-literal safety: most transforms go through `normalizeOutsideStrings`, which applies a mutation only to segments outside `"..."`. Keep new transforms within that helper.
- Keyword casing uses the `KEYWORDS` set at the top of the file; add new XC=BASIC keywords there. Note the set is also used by `normalizeArithmeticOperators` to decide unary vs. binary `+`/`-` (a sign after a keyword like `TO -1` is unary), so adding a keyword can change operator spacing.
- Exponent notation (`1e-3`) is special-cased in `isExponentSign` so the sign is not spaced.
- Line endings: if the source contains any `\r\n`, the whole output uses CRLF; otherwise LF. Presence of a trailing newline is preserved.

## Options

`xcBasicKeywordCase` (`upper` default | `lower` | `preserve`) and `xcBasicIndentSize` (int, default 2). Tests always run with `upper` / `2`.

## Tests

Fixtures are `test/fixtures/<name>-input.bas` → `<name>-expected.bas` (the `main` pair is `input.bas`/`expected.bas`). New fixtures must be registered in `fixturePairs` in `test/run-tests.mjs`. Every fixture is also checked for idempotency (formatting the output again must yield the same text) — any formatting change must keep this invariant.

## Release

Per README: run `npm run test:all` on a clean checkout, review formatting diff of `../examples/`, update `CHANGELOG.md`, publish as beta (`x.y.z-beta.n`) before promoting to stable.
