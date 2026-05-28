import fs from "node:fs";
import path from "node:path";
import prettier from "prettier";
import plugin from "../src/index.mjs";

function listBasFiles(dir) {
  const out = [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...listBasFiles(fullPath));
      continue;
    }
    if (entry.isFile() && entry.name.toLowerCase().endsWith(".bas")) {
      out.push(fullPath);
    }
  }
  return out;
}

const examplesDir = path.resolve(process.cwd(), "..", "examples");
if (!fs.existsSync(examplesDir)) {
  console.error(`Examples directory not found: ${examplesDir}`);
  process.exit(1);
}

const files = listBasFiles(examplesDir);
if (files.length === 0) {
  console.error(`No .bas files found under: ${examplesDir}`);
  process.exit(1);
}

for (const filePath of files) {
  const source = fs.readFileSync(filePath, "utf8");
  const firstPass = await prettier.format(source, {
    parser: "xcbasic",
    plugins: [plugin],
    xcBasicKeywordCase: "upper",
    xcBasicIndentSize: 2
  });

  const secondPass = await prettier.format(firstPass, {
    parser: "xcbasic",
    plugins: [plugin],
    xcBasicKeywordCase: "upper",
    xcBasicIndentSize: 2
  });

  if (firstPass !== secondPass) {
    console.error(`Non-idempotent formatting detected for: ${path.relative(process.cwd(), filePath)}`);
    process.exit(1);
  }
}

console.log(`prettier-plugin-xcbasic: corpus idempotency passed (${files.length} files)`);

