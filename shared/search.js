const STOP_WORDS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'by', 'can', 'do', 'does', 'for',
  'from', 'get', 'give', 'good', 'have', 'help', 'how', 'i', 'if', 'in', 'into',
  'is', 'it', 'its', 'keep', 'make', 'me', 'more', 'my', 'of', 'on', 'or', 'our',
  'should', 'some', 'tell', 'that', 'the', 'their', 'them', 'there', 'this',
  'to', 'use', 'using', 'very', 'want', 'ways', 'what', 'when', 'where', 'which',
  'why', 'with', 'would', 'you', 'your', 'about', 'best', 'daily', 'please',
  'tips', 'tip', 'eco', 'sustainable', 'sustainability', 'student', 'students',
]);

const SYNONYMS = new Map([
  ['faucet', ['tap', 'sink']],
  ['taps', ['tap', 'faucet']],
  ['showering', ['shower', 'bath']],
  ['bathing', ['bath', 'shower', 'bucket']],
  ['drip', ['leak', 'dripping']],
  ['leaking', ['leak', 'drip', 'dripping']],
  ['trash', ['waste', 'garbage', 'bin', 'litter']],
  ['garbage', ['waste', 'trash', 'bin', 'litter']],
  ['rubbish', ['waste', 'trash', 'litter']],
  ['composting', ['compost', 'organic', 'peels']],
  ['segregation', ['segregate', 'separate', 'sort']],
  ['sorting', ['segregate', 'separate', 'sort']],
  ['power', ['electricity', 'energy', 'socket']],
  ['energy', ['electricity', 'power', 'solar']],
  ['lights', ['light', 'bulb', 'led']],
  ['bulbs', ['bulb', 'light', 'led']],
  ['chargers', ['charger', 'unplug', 'standby']],
  ['plastics', ['plastic', 'bottle', 'wrapper']],
  ['bottles', ['bottle', 'plastic', 'glass']],
  ['cans', ['can', 'metal', 'aluminum']],
  ['ewaste', ['e-waste', 'battery', 'cable', 'electronics']],
  ['electronics', ['e-waste', 'phone', 'laptop', 'cable']],
  ['cycling', ['cycle', 'bicycle', 'transport']],
  ['bike', ['cycle', 'bicycle', 'transport']],
  ['warming', ['climate', 'greenhouse', 'heatwave']],
  ['carbon', ['climate', 'emissions', 'greenhouse']],
  ['co2', ['climate', 'emissions', 'greenhouse']],
  ['heatwaves', ['heatwave', 'heat', 'summer']],
  ['flooding', ['flood', 'drain', 'rain']],
  ['dorm', ['hostel', 'roommate']],
  ['canteen', ['mess', 'food']],
]);

export function tokenize(text) {
  const raw = String(text || '')
    .toLowerCase()
    .replace(/e-waste/g, 'ewaste')
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((token) => token.length >= 2 && !STOP_WORDS.has(token));

  const expanded = new Set(raw);
  for (const token of raw) {
    if (token.endsWith('s') && token.length > 3) {
      expanded.add(token.slice(0, -1));
    }
    if (token === 'ewaste') {
      expanded.add('e-waste');
    }
    const mapped = SYNONYMS.get(token);
    if (mapped) {
      for (const syn of mapped) expanded.add(syn);
    }
  }
  return Array.from(expanded);
}

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Scores a user query strictly against the local knowledge base.
 * Returns the best entry only when confidence exceeds the minimum threshold,
 * otherwise returns null so the assistant never guesses.
 */
const GREETING_PATTERNS = [
  /^(hi|hii+|hello|hey|heyy+|yo|namaste|good\s*(morning|afternoon|evening|day))[\s!.?,]*$/i,
];
const HELP_PATTERNS = [
  /^(help|can you help|could you help|help me|what can you do|how do you work|who are you|what do you do|what is ecoassist|tell me about ecoassist|about ecoassist)[\s!.?,]*$/i,
];
const THANKS_PATTERNS = [
  /^(thanks|thank you|thx|tq|awesome|great|nice)[\s!.?,]*$/i,
];

export function matchConversationalPrompt(query) {
  const q = String(query || '').trim();
  if (!q) return null;
  if (GREETING_PATTERNS.some((re) => re.test(q))) {
    return {
      id: 'greet-01',
      answer:
        'Hi! What can I help you with today? Ask me anything about sustainability, water conservation, electricity, waste, recycling, climate change, or any UN SDG (1–17) — or tap a topic button below the chat!',
    };
  }
  if (HELP_PATTERNS.some((re) => re.test(q))) {
    return {
      id: 'help-01',
      answer:
        'EcoAssist AI is your student sustainability companion. What can I help you with? Ask any question about water, electricity, waste, recycling, climate change, or UN SDGs 1–17, check off Home or Hostel actions to grow your 3D ecosystem, use Voice mode, or upload a photo in Camera & Video Studio for instant analysis and follow-up chat.',
    };
  }
  if (THANKS_PATTERNS.some((re) => re.test(q))) {
    return {
      id: 'thanks-01',
      answer:
        "You're welcome! What else can I help you with today? Every small daily choice helps the living ecosystem grow.",
    };
  }
  return null;
}

export function searchKnowledgeBase(query, entries, weights = null) {
  const rawNormalized = String(query || '').toLowerCase().trim();
  if (!rawNormalized || rawNormalized.length < 3) {
    return null;
  }

  // Handle common SDG shorthand & typos like "stg1", "sdg4", "stg 13", "goal 14" (ALL 17 SDGs)
  const sdgQueryMatch = /\b(?:sdg|stg|goal)\s*-?\s*(1[0-7]|[1-9])\b/i.exec(rawNormalized);
  if (sdgQueryMatch) {
    const code = Number(sdgQueryMatch[1]);
    const preferredIds = {
      1: 'sdg-01',
      2: 'sdg-02',
      3: 'sdg-03',
      4: 'cli-04',
      5: 'sdg-05',
      6: 'wat-06',
      7: 'ele-05',
      8: 'sdg-08',
      9: 'sdg-09',
      10: 'sdg-10',
      11: 'was-05',
      12: 'was-01',
      13: 'cli-04',
      14: 'sdg-14',
      15: 'sdg-15',
      16: 'sdg-16',
      17: 'sdg-17',
    };
    const preferred =
      entries.find((e) => e.id === preferredIds[code]) ||
      entries.find((e) => (e.sdgs || []).includes(code));
    if (preferred) {
      return {
        entry: preferred,
        score: 10,
        phraseMatch: true,
        matchedTerms: [`sdg ${code}`],
      };
    }
  }

  const normalizedQuery = rawNormalized;

  const queryTokens = tokenize(normalizedQuery);
  if (queryTokens.length === 0) {
    return null;
  }

  let best = null;

  for (const entry of entries) {
    let score = 0;
    let phraseMatch = false;
    const matchedTerms = new Set();

    const topicLower = entry.topic.toLowerCase();
    const questionLower = entry.question.toLowerCase();
    const answerLower = entry.answer.toLowerCase();
    const keywordTokens = new Set();

    for (const kw of entry.keywords || []) {
      const kwLower = kw.toLowerCase();
      if (kwLower.length >= 3) {
        const isMultiWord = kwLower.includes(' ') || kwLower.includes('-');
        const re = new RegExp(`\\b${escapeRegex(kwLower)}\\b`, 'i');
        if (re.test(normalizedQuery)) {
          if (isMultiWord) {
            score += 5.5;
            phraseMatch = true;
            matchedTerms.add(kwLower);
          } else {
            score += 3.0;
            matchedTerms.add(kwLower);
          }
        }
      }
      for (const t of tokenize(kwLower)) keywordTokens.add(t);
    }

    const questionTokens = new Set(tokenize(questionLower));
    const answerTokens = new Set(tokenize(answerLower));
    const topicTokens = new Set(tokenize(topicLower));

    for (const token of queryTokens) {
      if (keywordTokens.has(token)) {
        score += 2.6;
        matchedTerms.add(token);
      } else if (questionTokens.has(token)) {
        score += 2.0;
        matchedTerms.add(token);
      } else if (topicTokens.has(token)) {
        score += 1.6;
        matchedTerms.add(token);
      } else if (answerTokens.has(token)) {
        score += 0.6;
        matchedTerms.add(token);
      }
    }

    if (matchedTerms.size >= 2) {
      score += 2.0;
    }

    // Apply lightweight contextual reinforcement weights from user feedback (+1 / -1)
    if (weights && score > 0) {
      const entryReward = Number(weights.entryRewards?.[entry.id] || 0);
      const topicReward = Number(weights.topicRewards?.[entry.topic] || 0);
      score += Math.max(-2.5, Math.min(3.0, entryReward * 1.1 + topicReward * 0.45));
    }

    if (!best || score > best.score) {
      best = {
        entry,
        score,
        phraseMatch,
        matchedTerms: Array.from(matchedTerms),
      };
    }
  }

  // Strict grounding gate: require either a multi-word domain phrase match,
  // OR at least 2 distinct matched domain terms with solid score,
  // OR a very strong single distinctive keyword (e.g. "compost", "e-waste", "greywater").
  const STRONG_SINGLE_TERMS = new Set([
    'water', 'electricity', 'energy', 'waste', 'plastic', 'plastics', 'trash',
    'garbage', 'litter', 'tree', 'trees', 'tap', 'faucet', 'shower', 'bath',
    'bucket', 'leak', 'drip', 'dripping', 'flush', 'charger', 'chargers',
    'unplug', 'standby', 'vampire', 'light', 'bulb', 'led', 'laptop', 'phone',
    'fridge', 'kettle', 'ac', 'cooling', 'solar', 'recycle', 'recycling',
    'paper', 'cardboard', 'glass', 'metal', 'aluminum', 'can', 'cans',
    'compost', 'composting', 'greywater', 'e-waste', 'ewaste', 'battery',
    'batteries', 'wish-cycling', 'segregate', 'segregation', 'heatwave',
    'mitigation', 'adaptation', 'rainwater', 'carpool', 'cycle', 'bicycle',
    'walk', 'climate', 'food', 'mess', 'notebook', 'repair', 'donate',
  ]);

  if (!best) return null;
  const hasStrongSingle =
    best.matchedTerms.length === 1 && STRONG_SINGLE_TERMS.has(best.matchedTerms[0]);

  if (
    !best.phraseMatch &&
    !hasStrongSingle &&
    (best.matchedTerms.length < 2 || best.score < 6.0)
  ) {
    return null;
  }

  return best;
}

export function buildKBContextSummary(entries) {
  return entries
    .map(
      (e) =>
        `ID: ${e.id} | Topic: ${e.topic} | SDGs: ${e.sdgs.join(',')} | Question: ${e.question}\nAnswer: ${e.answer}`
    )
    .join('\n\n');
}
