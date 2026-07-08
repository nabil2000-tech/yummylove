// Strip broken/mojibake text and dedupe garbage from product copy.
export function cleanText(s: string | null | undefined): string {
  if (!s) return "";
  let out = s
    .replace(/[\?]{2,}/g, " ")
    .replace(/\s*\?\s*\?\s*/g, " ")
    .replace(/[\u0000-\u0008\u000B-\u001F]/g, " ");

  // Remove immediate duplicate words (case-insensitive), e.g. "soft soft skin" -> "soft skin"
  out = out.replace(/\b([\p{L}\p{N}'’-]+)(\s+\1\b)+/giu, "$1");

  // Remove duplicate consecutive phrases (2-6 words) "best for skin best for skin"
  for (let n = 6; n >= 2; n--) {
    const re = new RegExp(
      `(\\b(?:[\\p{L}\\p{N}'’-]+\\s+){${n - 1}}[\\p{L}\\p{N}'’-]+)(?:\\s+\\1\\b)+`,
      "giu",
    );
    out = out.replace(re, "$1");
  }

  // Dedupe duplicate sentences split by . ! ? ; or newlines
  const seen = new Set<string>();
  out = out
    .split(/(?<=[\.!\?؟;])\s+|\n+/)
    .filter((line) => {
      const k = line.trim().toLowerCase();
      if (!k) return false;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .join("\n");

  return out
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function isGibberishName(name: string | null | undefined): boolean {
  const n = (name || "").trim();
  if (!n) return true;
  if (/^[\?\s]+$/.test(n)) return true;
  const letters = n.replace(/[^A-Za-z\u0600-\u06FF]/g, "");
  return letters.length < 2;
}
