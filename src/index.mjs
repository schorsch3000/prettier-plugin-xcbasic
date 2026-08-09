const KEYWORDS = new Set([
  "AND",
  "AS",
  "ASM",
  "BACKGROUND",
  "BORDER",
  "BYTES",
  "CALL",
  "CASE",
  "CHARAT",
  "CHARSET",
  "CLOSE",
  "CONST",
  "CONTINUE",
  "DATA",
  "DECLARE",
  "DIM",
  "DO",
  "DOKE",
  "ELSE",
  "END",
  "ERROR",
  "EXIT",
  "FAST",
  "FASTINTERRUPT",
  "FILTER",
  "FOR",
  "FUNCTION",
  "GET",
  "GOSUB",
  "GOTO",
  "IF",
  "INCLUDE",
  "INCBIN",
  "INLINEDATA",
  "INPUT",
  "IRQ",
  "LET",
  "LOAD",
  "LOCATE",
  "LOOP",
  "MEMCPY",
  "MEMSET",
  "MEMSHIFT",
  "NEXT",
  "NOBASICLOADER",
  "ON",
  "OPEN",
  "OPTION",
  "OR",
  "ORIGIN",
  "POKE",
  "PRINT",
  "PRIVATE",
  "RANDOMIZE",
  "READ",
  "REM",
  "RETURN",
  "SAVE",
  "SCREEN",
  "SELECT",
  "SHARED",
  "SOUND",
  "SPRITE",
  "STATIC",
  "STEP",
  "SUB",
  "SWAP",
  "SYS",
  "TARGET",
  "TEXTAT",
  "THEN",
  "TO",
  "TYPE",
  "UNTIL",
  "VMODE",
  "VOICE",
  "VOLUME",
  "WAIT",
  "WHILE",
  "WRITE"
]);

const parserName = "xcbasic";
const astFormat = "xcbasic-ast";

function normalizeKeyword(word, keywordCase) {
  if (keywordCase === "preserve") {
    return word;
  }
  if (keywordCase === "lower") {
    return word.toLowerCase();
  }
  return word.toUpperCase();
}

function trimRight(text) {
  return text.replace(/[ \t]+$/g, "");
}

function splitByColonOutsideStrings(text) {
  const out = [];
  let inString = false;
  let chunk = "";

  function isWordBoundary(ch) {
    return !ch || !/[A-Za-z0-9_]/.test(ch);
  }

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];

    if (ch === '"') {
      if (inString && text[i + 1] === '"') {
        chunk += '""';
        i += 1;
        continue;
      }
      inString = !inString;
      chunk += ch;
      continue;
    }

    if (!inString && ch === ":") {
      out.push(chunk);
      chunk = "";
      continue;
    }

    // In XC=BASIC, REM comments consume the rest of the line, so
    // colons after REM are comment text, not statement separators.
    if (!inString) {
      const remCandidate = text.slice(i, i + 3);
      if (
        remCandidate.length === 3 &&
        remCandidate.toUpperCase() === "REM" &&
        isWordBoundary(text[i - 1]) &&
        isWordBoundary(text[i + 3])
      ) {
        chunk += text.slice(i);
        break;
      }
    }

    chunk += ch;
  }

  out.push(chunk);
  return out;
}

function normalizeOutsideStrings(text, mutateSegment) {
  let inString = false;
  let current = "";
  let out = "";

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];

    if (ch === '"') {
      if (inString && text[i + 1] === '"') {
        current += '""';
        i += 1;
        continue;
      }

      if (!inString) {
        out += mutateSegment(current);
        current = "";
      } else {
        out += current;
        current = "";
      }

      inString = !inString;
      out += ch;
      continue;
    }

    current += ch;
  }

  if (!inString) {
    out += mutateSegment(current);
  } else {
    out += current;
  }

  return out;
}

function normalizeWordCasing(text, keywordCase) {
  return normalizeOutsideStrings(text, (segment) =>
    segment.replace(/[A-Za-z_][A-Za-z0-9_]*/g, (word) => {
      const upper = word.toUpperCase();
      if (!KEYWORDS.has(upper)) {
        return word;
      }
      return normalizeKeyword(word, keywordCase);
    })
  );
}

function ensureKeywordStringSpacing(text) {
  let out = "";
  let inString = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (ch !== '"') {
      out += ch;
      continue;
    }

    if (inString && text[i + 1] === '"') {
      out += '""';
      i += 1;
      continue;
    }

    if (!inString) {
      const tokenMatch = /([A-Za-z_][A-Za-z0-9_]*)$/.exec(out);
      if (tokenMatch && KEYWORDS.has(tokenMatch[1].toUpperCase())) {
        const beforeQuote = out[out.length - 1] ?? "";
        if (beforeQuote !== " ") {
          out += " ";
        }
      }
    }

    inString = !inString;
    out += ch;
  }

  return out;
}

function trimRightSpaces(text) {
  return text.replace(/\s+$/g, "");
}

function prevNonSpaceChar(text) {
  for (let i = text.length - 1; i >= 0; i -= 1) {
    if (text[i] !== " ") {
      return text[i];
    }
  }
  return "";
}

function nextNonSpaceIndex(text, start) {
  let i = start;
  while (i < text.length && text[i] === " ") {
    i += 1;
  }
  return i;
}

function endsWithKeywordToken(text) {
  const match = /([A-Za-z_][A-Za-z0-9_]*)\s*$/.exec(text);
  if (!match) {
    return false;
  }
  return KEYWORDS.has(match[1].toUpperCase());
}

function isExponentSign(segment, opIndex) {
  const prev = segment[opIndex - 1] ?? "";
  const beforePrev = segment[opIndex - 2] ?? "";
  const next = segment[opIndex + 1] ?? "";
  return (prev === "e" || prev === "E") && /[0-9]/.test(beforePrev) && /[0-9]/.test(next);
}

function normalizeArithmeticOperators(segment) {
  let out = "";

  for (let i = 0; i < segment.length; i += 1) {
    const ch = segment[i];
    if (!["+", "-", "*", "/"].includes(ch)) {
      out += ch;
      continue;
    }

    if ((ch === "+" || ch === "-") && isExponentSign(segment, i)) {
      out += ch;
      continue;
    }

    const prev = prevNonSpaceChar(out);
    const nextIndex = nextNonSpaceIndex(segment, i + 1);
    const unary =
      (ch === "+" || ch === "-") &&
      (prev === "" || "([,:=<>+-*/".includes(prev) || endsWithKeywordToken(out));

    if (unary) {
      out = trimRightSpaces(out);
      if (prev !== "" && !"([".includes(prev)) {
        out += " ";
      }
      out += ch;
      i = nextIndex - 1;
      continue;
    }

    out = trimRightSpaces(out);
    if (out.length > 0 && !out.endsWith(" ")) {
      out += " ";
    }
    out += ch;
    if (nextIndex < segment.length) {
      out += " ";
    }
    i = nextIndex - 1;
  }

  return out;
}

function normalizeSpacing(text) {
  return normalizeOutsideStrings(text, (segment) => {
    let s = segment;
    s = s.replace(/\s+/g, " ");
    s = s.replace(/\s*,\s*/g, ", ");
    s = s.replace(/\s*;\s*/g, "; ");
    s = s.replace(/\s*(<=|>=|<>|=|<|>)\s*/g, " $1 ");
    s = normalizeArithmeticOperators(s);
    s = s.replace(/\s+/g, " ");
    return s;
  })
    .trim()
    .replace(/\s+,/g, ",")
    .replace(/\s+;/g, ";");
}

function normalizeStatement(stmt, options) {
  const trimmed = stmt.trim();
  if (!trimmed) {
    return "";
  }

  const remMatch = /^rem\b(.*)$/i.exec(trimmed);
  if (remMatch) {
    const keyword = normalizeKeyword("REM", options.xcBasicKeywordCase);
    const rest = remMatch[1].replace(/^\s+/, "");
    return rest ? `${keyword} ${rest}` : keyword;
  }

  const normalized = normalizeWordCasing(normalizeSpacing(trimmed), options.xcBasicKeywordCase);
  return ensureKeywordStringSpacing(normalized);
}

function getPrefixAndStatements(line) {
  const numbered = /^\s*(\d+)\s*(.*)$/.exec(line);
  if (numbered) {
    return { prefix: numbered[1], body: numbered[2] ?? "" };
  }

  const labeled = /^\s*([A-Za-z_][A-Za-z0-9_]*:)\s*(.*)$/.exec(line);
  if (labeled) {
    return { prefix: labeled[1], body: labeled[2] ?? "" };
  }

  return { prefix: "", body: line.trim() };
}

function shouldDedentBefore(lineUpper) {
  return (
    lineUpper.startsWith("END IF") ||
    lineUpper === "ELSE" ||
    lineUpper.startsWith("CASE") ||
    lineUpper.startsWith("LOOP") ||
    lineUpper.startsWith("NEXT") ||
    lineUpper.startsWith("END SELECT") ||
    lineUpper.startsWith("END FUNCTION") ||
    lineUpper.startsWith("END SUB") ||
    lineUpper.startsWith("END TYPE")
  );
}

function shouldIndentAfter(lineUpper) {
  if (lineUpper === "ELSE") {
    return true;
  }
  if (lineUpper.startsWith("CASE ") || lineUpper === "CASE") {
    return true;
  }

  const isIfHeader = lineUpper.startsWith("IF ") && lineUpper.endsWith(" THEN");
  const isFor = lineUpper.startsWith("FOR ");
  const isDo = lineUpper === "DO" || lineUpper.startsWith("DO ");
  const isSelect = lineUpper.startsWith("SELECT CASE");
  const isType = lineUpper.startsWith("TYPE ");
  const isFunction = lineUpper.startsWith("FUNCTION ") || lineUpper.startsWith("SUB ");
  const isDeclare = lineUpper.startsWith("DECLARE FUNCTION") || lineUpper.startsWith("DECLARE SUB");

  return (isIfHeader || isFor || isDo || isSelect || isType || isFunction) && !isDeclare;
}

function formatSource(source, options) {
  const eol = source.includes("\r\n") ? "\r\n" : "\n";
  const hasTrailingEol = source.endsWith("\n");
  const lines = source.replace(/\r\n/g, "\n").split("\n");
  const out = [];

  let indentLevel = 0;
  let inAsm = false;

  for (const originalLine of lines) {
    const line = trimRight(originalLine);
    const trimmed = line.trim();

    if (!trimmed) {
      out.push("");
      continue;
    }

    const upper = trimmed.toUpperCase();

    if (inAsm) {
      if (upper === "END ASM") {
        inAsm = false;
        out.push(normalizeKeyword("END", options.xcBasicKeywordCase) + " " + normalizeKeyword("ASM", options.xcBasicKeywordCase));
      } else {
        out.push(line);
      }
      continue;
    }

    if (upper === "ASM") {
      out.push(normalizeKeyword("ASM", options.xcBasicKeywordCase));
      inAsm = true;
      continue;
    }

    const { prefix, body } = getPrefixAndStatements(trimmed);
    const statements = splitByColonOutsideStrings(body)
      .map((stmt) => normalizeStatement(stmt, options))
      .filter(Boolean);

    const normalized = statements.join(" : ");
    const firstUpper = (statements[0] ?? "").toUpperCase();

    if (!prefix && shouldDedentBefore(firstUpper)) {
      indentLevel = Math.max(0, indentLevel - 1);
    }

    const indent = prefix ? "" : " ".repeat(indentLevel * options.xcBasicIndentSize);
    const baseLine = prefix ? (normalized ? `${prefix} ${normalized}` : prefix) : `${indent}${normalized}`;
    out.push(baseLine);

    if (!prefix && shouldIndentAfter(firstUpper)) {
      indentLevel += 1;
    }
  }

  let formatted = out.join(eol);
  if (hasTrailingEol && !formatted.endsWith(eol)) {
    formatted += eol;
  }
  return formatted;
}

const plugin = {
  languages: [
    {
      name: "XC=BASIC",
      parsers: [parserName],
      extensions: [".bas"],
      vscodeLanguageIds: ["basic"]
    }
  ],
  options: {
    xcBasicKeywordCase: {
      type: "choice",
      category: "Global",
      default: "upper",
      description: "Keyword casing strategy for XC=BASIC code.",
      choices: [
        { value: "upper", description: "Format keywords as UPPERCASE." },
        { value: "lower", description: "Format keywords as lowercase." },
        { value: "preserve", description: "Keep keyword casing unchanged." }
      ]
    },
    xcBasicIndentSize: {
      type: "int",
      category: "Global",
      default: 2,
      description: "Number of spaces used for indentation.",
      validate: (value) => Number.isInteger(value) && value >= 0
    }
  },
  parsers: {
    [parserName]: {
      parse: (text, options) => ({ type: "Program", source: formatSource(text, options) }),
      astFormat,
      locStart: () => 0,
      locEnd: (node) => node.source.length
    }
  },
  printers: {
    [astFormat]: {
      print: (path) => path.getValue().source
    }
  }
};

export default plugin;

