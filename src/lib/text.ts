export function formatDescription(text: unknown, fallback = "") {
  if (typeof text !== "string") return fallback;
  const normalized = text.trim();
  if (!normalized) return fallback;
  if (normalized.toLowerCase() === "nan") return fallback;
  return normalized;
}

export function getRussianPluralWord(
  count: number,
  one: string,
  few: string,
  many: string
): string {
  const value = Math.abs(Number(count)) % 100;
  const lastDigit = value % 10;

  if (value >= 11 && value <= 14) return many;
  if (lastDigit === 1) return one;
  if (lastDigit >= 2 && lastDigit <= 4) return few;
  return many;
}

const RU_STOP_WORDS = new Set([
  "и",
  "в",
  "во",
  "на",
  "с",
  "со",
  "к",
  "ко",
  "по",
  "за",
  "из",
  "под",
  "над",
  "для",
  "от",
  "до",
  "о",
  "об",
  "обо",
  "у",
  "а",
  "но",
  "или",
]);

const RU_ADJECTIVE_ENDINGS = [
  "ого",
  "его",
  "ому",
  "ему",
  "ыми",
  "ими",
  "ый",
  "ий",
  "ой",
  "ое",
  "ее",
  "ая",
  "яя",
  "ую",
  "юю",
  "ых",
  "их",
  "ым",
  "им",
  "ом",
  "ем",
];

const RU_COMMON_ENDINGS = [
  "ами",
  "ями",
  "ях",
  "ах",
  "ам",
  "ям",
  "ов",
  "ев",
  "ом",
  "ем",
  "ой",
  "ей",
  "ия",
  "ие",
  "ию",
  "иям",
  "иях",
  "а",
  "я",
  "ы",
  "и",
  "у",
  "ю",
  "е",
  "о",
];

function normalizeSearchText(text: string): string {
  return text
    .toLocaleLowerCase()
    .replace(/ё/g, "е")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function transliterateCyrillicToLatin(input: string): string {
  const map: Record<string, string> = {
    а: "a",
    б: "b",
    в: "v",
    г: "g",
    д: "d",
    е: "e",
    ж: "zh",
    з: "z",
    и: "i",
    й: "y",
    к: "k",
    л: "l",
    м: "m",
    н: "n",
    о: "o",
    п: "p",
    р: "r",
    с: "s",
    т: "t",
    у: "u",
    ф: "f",
    х: "kh",
    ц: "ts",
    ч: "ch",
    ш: "sh",
    щ: "shch",
    ы: "y",
    э: "e",
    ю: "yu",
    я: "ya",
  };

  return input
    .split("")
    .map((char) => map[char] ?? char)
    .join("");
}

// Brand names do not always use academic transliteration. Keep short,
// product-confirmed spellings explicit so a two-letter query does not make
// the general fuzzy matcher overly permissive.
const SEARCH_TRANSLITERATION_ALIASES: Record<string, string[]> = {
  ши: ["she"],
  caesar: ["цезарь"],
  ceasar: ["цезарь"],
};

function transliterateLatinToCyrillic(input: string): string {
  const map: [string, string][] = [
    ["shch", "щ"],
    ["zh", "ж"],
    ["kh", "х"],
    ["ts", "ц"],
    ["ch", "ч"],
    ["sh", "ш"],
    ["h", "х"],
    ["yo", "е"],
    ["yu", "ю"],
    ["ya", "я"],
    ["ye", "е"],
    ["e", "е"],
    ["y", "й"],
    ["a", "а"],
    ["b", "б"],
    ["v", "в"],
    ["g", "г"],
    ["d", "д"],
    ["z", "з"],
    ["i", "и"],
    ["k", "к"],
    ["l", "л"],
    ["m", "м"],
    ["n", "н"],
    ["o", "о"],
    ["p", "п"],
    ["r", "р"],
    ["s", "с"],
    ["t", "т"],
    ["u", "у"],
    ["f", "ф"],
  ];

  let idx = 0;
  let result = "";

  while (idx < input.length) {
    const substring = input.slice(idx);
    const match = map.find(([latin]) => substring.startsWith(latin));

    if (match) {
      result += match[1];
      idx += match[0].length;
    } else {
      result += substring[0];
      idx += 1;
    }
  }

  return result;
}

function tokenizeSearchText(text: string): string[] {
  if (!text) return [];
  return normalizeSearchText(text)
    .split(" ")
    .map((v) => v.trim())
    .filter((v) => v.length >= 2 && !RU_STOP_WORDS.has(v));
}

function stripEnding(token: string, endings: string[], minStem = 4): string {
  for (const ending of endings) {
    if (!token.endsWith(ending)) continue;
    const stem = token.slice(0, -ending.length);
    if (stem.length >= minStem) return stem;
  }
  return token;
}

function stemRussianToken(token: string): string {
  if (!/^[а-я]+$/iu.test(token)) return token;

  const fromAdjective = stripEnding(token, RU_ADJECTIVE_ENDINGS, 4);
  if (fromAdjective !== token) return fromAdjective;

  const fromCommon = stripEnding(token, RU_COMMON_ENDINGS, 4);
  if (fromCommon !== token) return fromCommon;

  if (/[аеёиоуыэюя]$/iu.test(token) && token.length >= 5) {
    return token.slice(0, -1);
  }

  return token;
}

function commonPrefixLength(a: string, b: string): number {
  const minLen = Math.min(a.length, b.length);
  let prefix = 0;
  while (prefix < minLen && a[prefix] === b[prefix]) prefix += 1;
  return prefix;
}

function boundedEditDistance(a: string, b: string, maxDistance: number): number {
  if (Math.abs(a.length - b.length) > maxDistance) return maxDistance + 1;

  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);

  for (let i = 1; i <= a.length; i += 1) {
    const current = [i];
    let rowMin = current[0];

    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      const value = Math.min(
        previous[j] + 1,
        current[j - 1] + 1,
        previous[j - 1] + cost
      );
      current[j] = value;
      rowMin = Math.min(rowMin, value);
    }

    if (rowMin > maxDistance) return maxDistance + 1;
    previous = current;
  }

  return previous[b.length];
}

// # Опечатки. Первая буква должна совпасть, а короткому слову (4 буквы) разрешена только
// # пропущенная буква («пста» — паста): замена давала «борщ» = «Морс», «торт» = «тост».
function isTypoMatch(queryToken: string, targetToken: string, typedLength: number): boolean {
  const length = Math.min(typedLength, queryToken.length);
  if (length < 4 || queryToken[0] !== targetToken[0]) return false;
  if (length === 4) {
    return targetToken.length === queryToken.length + 1
      && boundedEditDistance(queryToken, targetToken, 1) <= 1;
  }

  const maxDistance = length >= 8 ? 2 : 1;
  return boundedEditDistance(queryToken, targetToken, maxDistance) <= maxDistance;
}

type TokenForms = { words: string[]; stems: string[] };

// Слово, его транслит в обе стороны и основы без окончаний.
function buildTokenForms(token: string): TokenForms {
  const words = new Set<string>();
  const add = (value: string) => {
    const normalized = normalizeSearchText(value).replace(/\s+/g, "");
    if (normalized) words.add(normalized);
  };

  add(token);
  add(transliterateCyrillicToLatin(token));
  add(transliterateLatinToCyrillic(token));
  // Латинская «c» в названиях блюд читается как «к»: carbonara, capuccino.
  add(transliterateLatinToCyrillic(token.replace(/c(?!h)/g, "k")));
  SEARCH_TRANSLITERATION_ALIASES[token]?.forEach(add);

  return { words: Array.from(words), stems: Array.from(words, stemRussianToken) };
}

function tokenFormScore(query: TokenForms, target: TokenForms, typedLength: number): number {
  let best = 0;

  query.words.forEach((q, qIndex) => {
    const qStem = query.stems[qIndex];
    target.words.forEach((t, tIndex) => {
      const tStem = target.stems[tIndex];
      let score = 0;
      if (q === t) score = 100;
      else if (t.startsWith(q)) score = 80;
      // Середина слова — только для длинного запроса: «бургер» находит «Чизбургер».
      else if (q.length >= 4 && t.includes(q)) score = 60;
      // Разные окончания: «тортов» — торт, «капучина» — капучино.
      else if (qStem === tStem) score = 50;
      // Производные: «тортик» — торт, «грибной» — грибы.
      else if (tStem.length >= 4 && qStem.startsWith(tStem) && qStem.length - tStem.length <= 2) score = 45;
      // «куриный» — курица: основы различаются только последней буквой.
      else if (qStem.length >= 5 && qStem.length === tStem.length && commonPrefixLength(qStem, tStem) === qStem.length - 1
        && (qStem !== q || tStem !== t)) score = 35;
      else if (isTypoMatch(q, t, typedLength)) score = 25;
      // Опечатка вместе с другим окончанием: «карбанару».
      else if (qStem.length >= 6 && tStem.length >= 6 && isTypoMatch(qStem, tStem, typedLength)) score = 20;
      best = Math.max(best, score);
    });
  });

  return best;
}

/**
 * Flexible search matcher for dish names:
 * - ignores word order
 * - tolerates common Russian inflections
 * - matches Latin/Cyrillic transliteration both ways
 * - tolerates a typo in longer words ("карбанара" -> "карбонара")
 * - tolerates one missing letter in short words ("пста" -> "паста")
 */
export function matchesSearchQuery(candidate: unknown, query: unknown): boolean {
  const candidateText = typeof candidate === "string" ? candidate : "";
  const queryText = typeof query === "string" ? query : "";
  const normalizedQuery = normalizeSearchText(queryText);

  const qTokens = tokenizeSearchText(queryText);
  if (!qTokens.length) {
    if (!normalizedQuery) return true;
    return normalizeSearchText(candidateText).includes(normalizedQuery);
  }

  const cTokens = tokenizeSearchText(candidateText);
  if (!cTokens.length) return false;

  const targets = cTokens.map(buildTokenForms);
  return qTokens.every((qToken) => {
    const forms = buildTokenForms(qToken);
    return targets.some((target) => tokenFormScore(forms, target, qToken.length) > 0);
  });
}

export function getSearchQueryScore(candidate: unknown, query: unknown): number {
  const candidateText = typeof candidate === "string" ? candidate : "";
  const queryText = typeof query === "string" ? query : "";
  const normalizedCandidate = normalizeSearchText(candidateText);
  const normalizedQuery = normalizeSearchText(queryText);

  if (!normalizedQuery) return 0;
  if (!normalizedCandidate) return Number.NEGATIVE_INFINITY;

  const compactCandidate = normalizedCandidate.replace(/\s+/g, "");
  const compactQuery = normalizedQuery.replace(/\s+/g, "");

  if (normalizedCandidate === normalizedQuery || compactCandidate === compactQuery) {
    return 10000;
  }

  let phraseScore = 0;
  if (normalizedCandidate.startsWith(normalizedQuery)) {
    phraseScore = 9000;
  } else if (normalizedCandidate.includes(` ${normalizedQuery}`)) {
    phraseScore = 8200;
  } else if (normalizedCandidate.includes(normalizedQuery)) {
    phraseScore = 7600;
  } else if (compactCandidate.includes(compactQuery)) {
    phraseScore = 7000;
  }

  const qTokens = tokenizeSearchText(queryText);
  const cTokens = tokenizeSearchText(candidateText);
  if (!qTokens.length || !cTokens.length) return phraseScore;

  const targets = cTokens.map(buildTokenForms);
  let tokenScore = 0;
  for (const qToken of qTokens) {
    const forms = buildTokenForms(qToken);
    let best = 0;
    for (const target of targets) {
      best = Math.max(best, tokenFormScore(forms, target, qToken.length));
    }
    if (best <= 0) return phraseScore || Number.NEGATIVE_INFINITY;
    tokenScore += best;
  }

  const averageTokenScore = tokenScore / qTokens.length;
  const coverageBonus = qTokens.length > 1 ? qTokens.length * 10 : 0;

  return Math.max(phraseScore, 1000 + averageTokenScore + coverageBonus);
}
