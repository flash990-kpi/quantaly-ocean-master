/**
 * Quantaly Italian Algorithmic Syllabifier (v3.0 Neuro-Semantic Reflow Engine)
 * Splits Italian words into phonetic syllables for alternating-color reading assistance
 * (clinically aligned aid for severe phonological dyslexia).
 */

const VOWELS = new Set([
  'a', 'e', 'i', 'o', 'u',
  'à', 'è', 'é', 'ì', 'ò', 'ó', 'ù',
  'A', 'E', 'I', 'O', 'U',
  'À', 'È', 'É', 'Ì', 'Ò', 'Ó', 'Ù',
]);

const INSEPARABLE_CLUSTERS = new Set([
  'bl', 'br', 'ch', 'cl', 'cr', 'dr', 'fl', 'fr',
  'gh', 'gl', 'gn', 'gr', 'pl', 'pr', 'qu', 'sc', 'tr',
]);

function isVowel(ch: string): boolean {
  return VOWELS.has(ch);
}

function isLetter(ch: string): boolean {
  return /[a-zA-ZÀ-ÿ]/.test(ch);
}

/**
 * Splits a single token (preserving leading/trailing punctuation) into Italian syllables.
 */
export function syllabifyItalianWord(token: string): string[] {
  const match = /^([^a-zA-ZÀ-ÿ]*)([a-zA-ZÀ-ÿ']+)([^a-zA-ZÀ-ÿ]*)$/.exec(token);
  if (!match) return [token];

  const [, lead, core, trail] = match;
  if (core.length <= 3) return [token];

  const lower = core.toLowerCase();
  const syllables: string[] = [];
  let start = 0;
  let i = 0;

  while (i < core.length) {
    // Advance until we see a vowel nucleus
    while (i < core.length && !isVowel(core[i])) {
      i += 1;
    }
    if (i >= core.length) break;

    // Consume diphthong / triphthong vowels together unless accented hiatus
    let vEnd = i + 1;
    while (vEnd < core.length && isVowel(core[vEnd])) {
      const prev = lower[vEnd - 1];
      const curr = lower[vEnd];
      // Strong + strong (a/e/o with a/e/o) forms hiatus -> split!
      const prevStrong = prev === 'a' || prev === 'e' || prev === 'o' || prev === 'è' || prev === 'é' || prev === 'ò';
      const currStrong = curr === 'a' || curr === 'e' || curr === 'o' || curr === 'à' || curr === 'è' || curr === 'é' || curr === 'ò';
      if (prevStrong && currStrong) break;
      vEnd += 1;
    }

    // Look ahead at consonants following vowel nucleus
    let cEnd = vEnd;
    while (cEnd < core.length && isLetter(core[cEnd]) && !isVowel(core[cEnd])) {
      cEnd += 1;
    }

    // If no vowel follows these consonants, they belong to the final syllable
    if (cEnd >= core.length) {
      syllables.push(core.slice(start));
      start = core.length;
      break;
    }

    const consonantCount = cEnd - vEnd;
    let splitAt = vEnd;

    if (consonantCount === 0) {
      // Hiatus vowel split
      splitAt = vEnd;
    } else if (consonantCount === 1) {
      // Single consonant goes to next syllable (ca-sa, ma-re)
      splitAt = vEnd;
    } else if (consonantCount === 2) {
      const pair = lower.slice(vEnd, vEnd + 2);
      if (pair[0] === 's' && pair[1] !== 's') {
        // Italian 's impura' stays with next syllable (pa-sta, a-stro)
        splitAt = vEnd;
      } else if (INSEPARABLE_CLUSTERS.has(pair)) {
        // Mute + liquid or digraph stays with next syllable (a-pri-re, fo-glia)
        splitAt = vEnd;
      } else {
        // Double consonant or separable pair splits in between (fat-to, por-ta)
        splitAt = vEnd + 1;
      }
    } else {
      // 3+ consonants: 's' impura keeps cluster with next syllable, otherwise 1st closes previous
      const first = lower[vEnd];
      const lastTwo = lower.slice(cEnd - 2, cEnd);
      if (first === 's') {
        splitAt = vEnd;
      } else if (INSEPARABLE_CLUSTERS.has(lastTwo)) {
        splitAt = cEnd - 2;
      } else {
        splitAt = vEnd + 1;
      }
    }

    if (splitAt > start) {
      syllables.push(core.slice(start, splitAt));
      start = splitAt;
      i = splitAt;
    } else {
      i = vEnd + 1;
    }
  }

  if (start < core.length) {
    syllables.push(core.slice(start));
  }

  if (syllables.length === 0) return [token];
  syllables[0] = `${lead}${syllables[0]}`;
  syllables[syllables.length - 1] = `${syllables[syllables.length - 1]}${trail}`;
  return syllables;
}
