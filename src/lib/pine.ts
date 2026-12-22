/**
 * Lightweight structural validation for Pine Script v5.
 * This is NOT the TradingView compiler — it catches the common syntax
 * mistakes that block scripts from loading (missing version, v4 study(),
 * unbalanced brackets, tabs) before a script is saved to the library.
 */
export function validatePineSyntax(code: string): string[] {
  const errors: string[] = [];
  const trimmed = code.trim();
  if (!trimmed) {
    errors.push("Script is empty.");
    return errors;
  }
  if (!/^\/\/@version=5/.test(trimmed)) {
    errors.push("Missing `//@version=5` on the first line.");
  }
  if (!/\b(indicator|strategy|library)\s*\(/.test(trimmed)) {
    errors.push("Script must declare indicator(), strategy() or library().");
  }
  if (/\bstudy\s*\(/.test(trimmed)) {
    errors.push("`study()` is Pine v4 syntax — use `indicator()` in v5.");
  }
  const pairs: Array<[string, string, string]> = [
    ["(", ")", "parentheses"],
    ["[", "]", "square brackets"],
    ["{", "}", "braces"],
  ];
  for (const [open, close, label] of pairs) {
    let depth = 0;
    for (const char of trimmed) {
      if (char === open) depth += 1;
      if (char === close) depth -= 1;
      if (depth < 0) break;
    }
    if (depth !== 0) errors.push(`Unbalanced ${label}.`);
  }
  if (trimmed.includes("\t")) {
    errors.push("Tabs found — Pine requires spaces for indentation.");
  }
  return errors;
}
