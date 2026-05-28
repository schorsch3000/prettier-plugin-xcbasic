import fs from "node:fs";
import path from "node:path";
import prettier from "prettier";
import plugin from "../src/index.mjs";

const fixtureDir = path.join(process.cwd(), "test", "fixtures");
const fixturePairs = [
  { name: "main", input: "input.bas", expected: "expected.bas" },
  { name: "edge", input: "edge-input.bas", expected: "edge-expected.bas" },
  { name: "paren", input: "paren-input.bas", expected: "paren-expected.bas" },
  { name: "labels", input: "labels-input.bas", expected: "labels-expected.bas" },
  { name: "rem", input: "rem-input.bas", expected: "rem-expected.bas" }
];

for (const pair of fixturePairs) {
  const input = fs.readFileSync(path.join(fixtureDir, pair.input), "utf8");
  const expected = fs.readFileSync(path.join(fixtureDir, pair.expected), "utf8");

  const output = await prettier.format(input, {
    parser: "xcbasic",
    plugins: [plugin],
    xcBasicKeywordCase: "upper",
    xcBasicIndentSize: 2
  });

  const outputSecondPass = await prettier.format(output, {
    parser: "xcbasic",
    plugins: [plugin],
    xcBasicKeywordCase: "upper",
    xcBasicIndentSize: 2
  });

  if (output !== expected) {
    console.error(`Formatted output differs from expected fixture: ${pair.name}`);
    console.error("--- expected ---");
    console.error(expected);
    console.error("--- actual ---");
    console.error(output);
    process.exit(1);
  }

  if (outputSecondPass !== output) {
    console.error(`Formatter is not idempotent for fixture: ${pair.name}`);
    console.error("--- first pass ---");
    console.error(output);
    console.error("--- second pass ---");
    console.error(outputSecondPass);
    process.exit(1);
  }
}

console.log("prettier-plugin-xcbasic: all fixture tests passed");

