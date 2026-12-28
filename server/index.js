import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';
import {
  searchKnowledgeBase,
  buildKBContextSummary,
  matchConversationalPrompt,
} from '../shared/search.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const KB_PATH = path.join(ROOT_DIR, 'src', 'data', 'knowledgeBase.json');

const knowledgeBase = JSON.parse(fs.readFileSync(KB_PATH, 'utf-8'));
const kbById = new Map(knowledgeBase.map((entry) => [entry.id, entry]));
const kbContextText = buildKBContextSummary(knowledgeBase);

const FIVE_TOPICS = ['water', 'electricity', 'waste', 'recycling', 'climate change'];
const VALID_SDGS = new Set([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17]);
const VALID_PARTS = new Set(['river', 'solar', 'trees', 'streets', 'sky']);

const PORT = Number(process.env.PORT || 3001);
const CHAT_MODEL = process.env.GEMINI_CHAT_MODEL || 'gemini-3.5-flash-lite';
const GROQ_CHAT_MODEL = process.env.GROQ_CHAT_MODEL || 'openai/gpt-oss-20b';
const VISION_MODEL = process.env.GEMINI_VISION_MODEL || 'gemini-3.5-flash-lite';
const LIVE_MODEL = process.env.GEMINI_LIVE_MODEL || 'gemini-4-live';
const VIDEO_MODEL = process.env.GEMINI_VIDEO_MODEL || 'gemini-omni-1.2-flash';

function getApiKey() {
  const key = (process.env.GEMINI_API_KEY || '').trim();
  return key.length > 0 ? key : null;
}

function getGroqApiKey() {
  const key = (process.env.GROQ_API_KEY || '').trim();
  return key.length > 0 ? key : null;
}

function getChatProvider() {
  if (getApiKey()) return 'gemini';
  if (getGroqApiKey()) return 'groq';
  return 'offline';
}

function getGenAI({ apiVersion = 'v1', timeout } = {}) {
  const apiKey = getApiKey();
  if (!apiKey) return null;
  const httpOptions = { apiVersion };
  if (timeout) httpOptions.timeout = timeout;
  return new GoogleGenAI({ apiKey, httpOptions });
}

function parseDataUrl(dataUrl) {
  if (typeof dataUrl !== 'string') return null;
  const match = /^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(
    dataUrl.trim()
  );
  if (!match) return null;
  return {
    mimeType: match[1] === 'image/jpg' ? 'image/jpeg' : match[1],
    data: match[2],
  };
}

function parseMatchHeader(rawLine) {
  const cleaned = String(rawLine || '')
    .replace(/[`*_#]/g, '')
    .trim();
  const match = /MATCH:\s*([a-z]{3}-\d{2}|GENERAL|NONE)/i.exec(cleaned);
  return match ? match[1].toUpperCase() : null;
}
function buildDeclineText() {
  return `I couldn't find a matching entry in the EcoAssist knowledge base for that question, so I won't guess. Please try asking about one of these five topics: ${FIVE_TOPICS.join(', ')}.`;
}

function writeSSE(res, event, payload) {
  res.write(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`);
}

function streamOfflineFallback(res, question, settingMode, startTime, reason) {
  const match = searchKnowledgeBase(question, knowledgeBase);
  const ttftMs = Math.max(1, Math.round(performance.now() - startTime));

  if (!match) {
    const decline = buildDeclineText();
    writeSSE(res, 'meta', {
      matched: false,
      sdgs: [],
      source: 'offline-fallback',
      fallbackReason: reason,
      suggestedTopics: FIVE_TOPICS,
      ttftMs,
    });
    writeSSE(res, 'delta', { text: decline });
    writeSSE(res, 'done', {
      matched: false,
      totalMs: Math.max(1, Math.round(performance.now() - startTime)),
      source: 'offline-fallback',
    });
    res.end();
    return;
  }

  const entry = match.entry;
  const settingTip = settingMode === 'hostel' ? entry.hostelAction : entry.homeAction;
  const fullText = `${entry.answer}\n\nPractical ${settingMode} step: ${settingTip}`;

  writeSSE(res, 'meta', {
    matched: true,
    entryId: entry.id,
    topic: entry.topic,
    sdgs: entry.sdgs,
    ecosystemPart: entry.ecosystemPart,
    actionTitle: entry.actionTitle,
    source: 'offline-fallback',
    fallbackReason: reason,
    matchedTerms: match.matchedTerms,
    ttftMs,
  });

  writeSSE(res, 'delta', { text: fullText });
  writeSSE(res, 'done', {
    matched: true,
    entryId: entry.id,
    totalMs: Math.max(1, Math.round(performance.now() - startTime)),
    source: 'offline-fallback',
  });
  res.end();
}

const app = express();
app.use(express.json({ limit: '16mb' }));

// Minimal security headers
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    geminiConfigured: Boolean(getApiKey()),
    groqConfigured: Boolean(getGroqApiKey()),
    chatProvider: getChatProvider(),
    models: {
      chat: CHAT_MODEL,
      groqChat: GROQ_CHAT_MODEL,
      vision: VISION_MODEL,
      live: LIVE_MODEL,
      video: VIDEO_MODEL,
    },
    knowledgeBaseCount: knowledgeBase.length,
  });
});

/**
 * Low-latency Groq SSE streaming helper (strictly KB-grounded with server-side ID verification).
 */
async function streamGroqChat({ res, question, systemInstruction, startTime, groqKey }) {
  const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${groqKey}`,
    },
    body: JSON.stringify({
      model: GROQ_CHAT_MODEL,
      stream: true,
      temperature: 0.2,
      max_tokens: 280,
      messages: [
        { role: 'system', content: systemInstruction },
        { role: 'user', content: question },
      ],
    }),
  });

  if (!response.ok || !response.body) {
    throw new Error(`Groq HTTP ${response.status}`);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let sseBuffer = '';
  let headerBuffer = '';
  let headerParsed = false;
  let matchedEntry = null;
  let isUnmatched = false;
  let ttftMs = null;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    sseBuffer += decoder.decode(value, { stream: true });

    const lines = sseBuffer.split('\n');
    sseBuffer = lines.pop() || '';

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line.startsWith('data:')) continue;
      const payload = line.slice(5).trim();
      if (!payload || payload === '[DONE]') continue;

      let parsed;
      try {
        parsed = JSON.parse(payload);
      } catch {
        continue;
      }

      const chunk = parsed.choices?.[0]?.delta?.content || '';
      if (!chunk) continue;

      if (!headerParsed) {
        headerBuffer += chunk;
        const newlineIdx = headerBuffer.indexOf('\n');
        if (newlineIdx === -1 && headerBuffer.length < 48) {
          continue;
        }
        const firstLine =
          newlineIdx >= 0 ? headerBuffer.slice(0, newlineIdx).trim() : headerBuffer.trim();
        const remainder = newlineIdx >= 0 ? headerBuffer.slice(newlineIdx + 1) : '';
        headerParsed = true;
        ttftMs = Math.max(1, Math.round(performance.now() - startTime));

        const parsedMatchId = parseMatchHeader(firstLine);
        if (!parsedMatchId || parsedMatchId === 'NONE') {
          isUnmatched = true;
          writeSSE(res, 'meta', {
            matched: false,
            sdgs: [],
            source: 'groq-stream',
            suggestedTopics: FIVE_TOPICS,
            ttftMs,
          });
          writeSSE(res, 'delta', { text: buildDeclineText() });
          break;
        }

        if (parsedMatchId === 'GENERAL') {
          matchedEntry = { id: 'general' };
          writeSSE(res, 'meta', {
            matched: true,
            entryId: 'general',
            sdgs: [],
            source: 'groq-stream',
            ttftMs,
          });
          if (remainder.length > 0) writeSSE(res, 'delta', { text: remainder });
          continue;
        }

        const verified = kbById.get(parsedMatchId.toLowerCase());
        if (!verified) {
          isUnmatched = true;
          writeSSE(res, 'meta', {
            matched: false,
            sdgs: [],
            source: 'groq-stream',
            suggestedTopics: FIVE_TOPICS,
            ttftMs,
          });
          writeSSE(res, 'delta', { text: buildDeclineText() });
          break;
        }

        matchedEntry = verified;
        writeSSE(res, 'meta', {
          matched: true,
          entryId: verified.id,
          topic: verified.topic,
          sdgs: verified.sdgs,
          ecosystemPart: verified.ecosystemPart,
          actionTitle: verified.actionTitle,
          source: 'groq-stream',
          ttftMs,
        });
        if (remainder.length > 0) {
          writeSSE(res, 'delta', { text: remainder });
        }
      } else if (!isUnmatched && matchedEntry) {
        writeSSE(res, 'delta', { text: chunk });
      }
    }
    if (isUnmatched) break;
  }

  if (!headerParsed) {
    return false;
  }

  writeSSE(res, 'done', {
    matched: Boolean(matchedEntry && !isUnmatched),
    entryId: matchedEntry?.id,
    totalMs: Math.max(1, Math.round(performance.now() - startTime)),
    source: 'groq-stream',
  });
  res.end();
  return true;
}

/**
 * Low-latency SSE chat endpoint strictly grounded in the JSON knowledge base.
 * Provider order: Gemini -> Groq -> Offline keyword fallback.
 * First line from AI must be `MATCH:<entry-id>` or `MATCH:NONE`.
 * Verified server-side before streaming any text to the user.
 */
app.post('/api/chat', async (req, res) => {
  const startTime = performance.now();
  const question = String(req.body?.question || '').trim().slice(0, 600);
  const settingMode = req.body?.settingMode === 'hostel' ? 'hostel' : 'home';
  const userMemory = req.body?.userMemory || null;

  const memoryPromptBlock = (() => {
    if (!userMemory) return '';
    const turns = Array.isArray(userMemory.recentTurns)
      ? userMemory.recentTurns
          .slice(0, 4)
          .map(
            (t) =>
              `- Q: ${String(t.question || '').slice(0, 140)} | A: ${String(t.answer || '').slice(0, 180)} | User rating: ${t.reward > 0 ? 'helpful (+1)' : t.reward < 0 ? 'not helpful (-1)' : 'neutral'}`
          )
          .join('\n')
      : '';
    const liked = Array.isArray(userMemory.likedTopics) && userMemory.likedTopics.length > 0
      ? `Preferred topics from positive feedback: ${userMemory.likedTopics.join(', ')}`
      : '';
    const disliked = Array.isArray(userMemory.dislikedEntryIds) && userMemory.dislikedEntryIds.length > 0
      ? `Avoid repeating these previously down-voted KB IDs unless directly asked: ${userMemory.dislikedEntryIds.join(', ')}`
      : '';
    const parts = [turns ? `Recent relevant user history:\n${turns}` : '', liked, disliked].filter(Boolean);
    return parts.length > 0
      ? `\n\nUSER MEMORY & FEEDBACK (use this to personalize continuity and improve helpfulness):\n${parts.join('\n')}`
      : '';
  })();

  if (!question) {
    res.status(400).json({ error: 'Please type a sustainability question.' });
    return;
  }

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  // Friendly greeting / help responses (instant, zero latency)
  const conversational = matchConversationalPrompt(question);
  if (conversational) {
    const ms = Math.max(1, Math.round(performance.now() - startTime));
    writeSSE(res, 'meta', {
      matched: true,
      entryId: conversational.id,
      sdgs: [],
      source: 'offline-fallback',
      ttftMs: ms,
    });
    writeSSE(res, 'delta', { text: conversational.answer });
    writeSSE(res, 'done', {
      matched: true,
      entryId: conversational.id,
      totalMs: ms,
      source: 'offline-fallback',
    });
    res.end();
    return;
  }

  const systemInstruction = `You are EcoAssist AI, a warm, helpful sustainability chatbot for students in a ${settingMode} setting.
RULES:
1. First check the Knowledge Base below. If one entry clearly matches the user's question (including SDG/STG 1–17 questions), output EXACTLY on line 1:
   MATCH:<entry-id>
   Then on the next line, warmly and clearly answer/rephrase from that entry in 2-4 concise sentences with practical tips.
2. If NO single KB entry matches (for example, a general sustainability question, "what is EcoAssist?", recommendations, or broad tips), STILL answer helpfully like a friendly chatbot! On line 1 write:
   MATCH:GENERAL
   Then on the next line, give a clear, practical 2-4 sentence answer (never invent fake litres, kWh, or CO2 savings numbers).
3. Users may ask by any UN SDG number from 1 to 17 (sometimes mistyped as "stg", e.g., "stg1" -> SDG 1).

KNOWLEDGE BASE:
${kbContextText}${memoryPromptBlock}`;

  const ai = getGenAI({ apiVersion: 'v1', timeout: 15_000 });
  const groqKey = getGroqApiKey();

  if (!ai) {
    if (groqKey) {
      try {
        const ok = await streamGroqChat({
          res,
          question,
          systemInstruction,
          startTime,
          groqKey,
        });
        if (ok) return;
      } catch (err) {
        console.error('[/api/chat] Groq stream failed, using offline fallback:', err?.message || err);
      }
    }
    streamOfflineFallback(res, question, settingMode, startTime, 'no_api_key');
    return;
  }

  let headerBuffer = '';
  let headerParsed = false;
  let matchedEntry = null;
  let isUnmatched = false;
  let ttftMs = null;

  try {
    const stream = await ai.interactions.create({
      model: CHAT_MODEL,
      system_instruction: systemInstruction,
      input: question,
      stream: true,
      store: false,
      generation_config: {
        temperature: 0.2,
        max_output_tokens: 280,
      },
    });

    for await (const event of stream) {
      if (event.event_type === 'step.delta' && event.delta?.type === 'text') {
        const chunk = event.delta.text || '';
        if (!chunk) continue;

        if (!headerParsed) {
          headerBuffer += chunk;
          const newlineIdx = headerBuffer.indexOf('\n');
          if (newlineIdx === -1 && headerBuffer.length < 48) {
            continue;
          }
          const firstLine =
            newlineIdx >= 0 ? headerBuffer.slice(0, newlineIdx).trim() : headerBuffer.trim();
          const remainder = newlineIdx >= 0 ? headerBuffer.slice(newlineIdx + 1) : '';
          headerParsed = true;
          ttftMs = Math.max(1, Math.round(performance.now() - startTime));

          const parsedMatchId = parseMatchHeader(firstLine);
          if (!parsedMatchId || parsedMatchId === 'NONE') {
            isUnmatched = true;
            writeSSE(res, 'meta', {
              matched: false,
              sdgs: [],
              source: 'gemini-stream',
              suggestedTopics: FIVE_TOPICS,
              ttftMs,
            });
            writeSSE(res, 'delta', { text: buildDeclineText() });
            break;
          }

          if (parsedMatchId === 'GENERAL') {
            matchedEntry = { id: 'general' };
            writeSSE(res, 'meta', {
              matched: true,
              entryId: 'general',
              sdgs: [],
              source: 'gemini-stream',
              ttftMs,
            });
            if (remainder.length > 0) writeSSE(res, 'delta', { text: remainder });
            continue;
          }

          const candidateId = parsedMatchId.toLowerCase();
          const verified = kbById.get(candidateId);
          if (!verified) {
            // Never allow a hallucinated entry ID through
            isUnmatched = true;
            writeSSE(res, 'meta', {
              matched: false,
              sdgs: [],
              source: 'gemini-stream',
              suggestedTopics: FIVE_TOPICS,
              ttftMs,
            });
            writeSSE(res, 'delta', { text: buildDeclineText() });
            break;
          }

          matchedEntry = verified;
          writeSSE(res, 'meta', {
            matched: true,
            entryId: verified.id,
            topic: verified.topic,
            sdgs: verified.sdgs,
            ecosystemPart: verified.ecosystemPart,
            actionTitle: verified.actionTitle,
            source: 'gemini-stream',
            ttftMs,
          });
          if (remainder.length > 0) {
            writeSSE(res, 'delta', { text: remainder });
          }
        } else if (!isUnmatched && matchedEntry) {
          writeSSE(res, 'delta', { text: chunk });
        }
      }
    }

    if (!headerParsed) {
      streamOfflineFallback(res, question, settingMode, startTime, 'empty_ai_response');
      return;
    }

    writeSSE(res, 'done', {
      matched: Boolean(matchedEntry && !isUnmatched),
      entryId: matchedEntry?.id,
      totalMs: Math.max(1, Math.round(performance.now() - startTime)),
      source: 'gemini-stream',
    });
    res.end();
  } catch (err) {
    console.error('[/api/chat] Gemini stream failed, using offline fallback:', err?.message || err);
    if (!headerParsed) {
      streamOfflineFallback(res, question, settingMode, startTime, 'ai_error');
    } else {
      writeSSE(res, 'done', {
        matched: Boolean(matchedEntry && !isUnmatched),
        entryId: matchedEntry?.id,
        totalMs: Math.max(1, Math.round(performance.now() - startTime)),
        source: 'gemini-stream',
      });
      res.end();
    }
  }
});

/**
 * Camera / Image sustainability problem analyzer using Gemini 4 Hydrogen (multimodal).
 */
app.post('/api/analyze-image', async (req, res) => {
  const ai = getGenAI({ apiVersion: 'v1', timeout: 45_000 });
  if (!ai) {
    res.status(503).json({
      error: 'gemini_not_configured',
      message:
        'Camera vision analysis requires a server-side GEMINI_API_KEY in .env. We never guess or fabricate image diagnoses offline.',
    });
    return;
  }

  const parsed = parseDataUrl(req.body?.imageDataUrl);
  if (!parsed) {
    res.status(400).json({ error: 'Invalid image payload. Expected PNG, JPEG, or WebP data URL.' });
    return;
  }

  const userNote = String(req.body?.note || '').trim().slice(0, 300);
  const settingMode = req.body?.settingMode === 'hostel' ? 'hostel' : 'home';

  const schema = {
    type: 'object',
    properties: {
      issueDetected: { type: 'string' },
      summary: { type: 'string' },
      topic: {
        type: 'string',
        enum: ['water', 'electricity', 'waste', 'recycling', 'climate change', 'other'],
      },
      severity: { type: 'string', enum: ['low', 'medium', 'high'] },
      solutions: {
        type: 'array',
        items: { type: 'string' },
      },
      matchedEntryIds: {
        type: 'array',
        items: { type: 'string' },
      },
      sdgs: {
        type: 'array',
        items: { type: 'integer' },
      },
      ecosystemPart: {
        type: 'string',
        enum: ['river', 'solar', 'trees', 'streets', 'sky'],
      },
      confidenceNote: { type: 'string' },
    },
    required: [
      'issueDetected',
      'summary',
      'topic',
      'severity',
      'solutions',
      'matchedEntryIds',
      'sdgs',
      'ecosystemPart',
      'confidenceNote',
    ],
  };

  const validIds = Array.from(kbById.keys()).join(', ');
  const prompt = `Inspect this photo accurately and honestly for a student living in a ${settingMode} setting.
User note (optional): ${userNote || 'None'}

Instructions:
- Provide a short, clear caption in issueDetected describing ONLY what is visibly present in the image.
- In confidenceNote, explicitly state what is NOT visible or cannot be confirmed from the image (for example: unseen pipe joints behind walls, exact water volume, or whether power is actually off) so the user never receives guesses.
- If lighting is dark, blurry, or no sustainability issue is visible, say so honestly in issueDetected and confidenceNote.
- Do NOT invent numeric savings (no fake litres, kWh, or CO2 numbers).
- Give 3-4 concise, practical solutions tailored to a ${settingMode} setting.
- Only include matchedEntryIds from this exact list when genuinely relevant: ${validIds}
- Only include sdgs from [1..17].`;

  const startTime = performance.now();
  try {
    const interaction = await ai.interactions.create({
      model: VISION_MODEL,
      input: [
        { type: 'image', mime_type: parsed.mimeType, data: parsed.data },
        { type: 'text', text: prompt },
      ],
      response_format: schema,
      store: false,
    });

    const rawText = interaction.output_text || '{}';
    const data = JSON.parse(rawText);

    const sanitized = {
      issueDetected: String(data.issueDetected || 'Scene inspected'),
      summary: String(data.summary || 'Unable to read a detailed summary.'),
      topic: FIVE_TOPICS.includes(data.topic) ? data.topic : 'other',
      severity: ['low', 'medium', 'high'].includes(data.severity) ? data.severity : 'low',
      solutions: Array.isArray(data.solutions)
        ? data.solutions.slice(0, 5).map((s) => String(s))
        : [],
      matchedEntryIds: Array.isArray(data.matchedEntryIds)
        ? data.matchedEntryIds.filter((id) => kbById.has(String(id))).slice(0, 3)
        : [],
      sdgs: Array.isArray(data.sdgs)
        ? Array.from(new Set(data.sdgs.map(Number).filter((n) => VALID_SDGS.has(n))))
        : [],
      ecosystemPart: VALID_PARTS.has(data.ecosystemPart) ? data.ecosystemPart : 'streets',
      confidenceNote: String(data.confidenceNote || ''),
    };

    res.json({
      analysis: sanitized,
      latencyMs: Math.round(performance.now() - startTime),
      model: VISION_MODEL,
    });
  } catch (err) {
    console.error('[/api/analyze-image] Error:', err?.message || err);
    res.status(502).json({
      error: 'vision_failed',
      message: `Image analysis failed: ${err?.message || 'Unexpected Gemini API error.'}`,
    });
  }
});

/**
 * Follow-up conversation about an uploaded or captured image.
 * Keeps the image context so students can keep asking questions to solve the issue.
 */
app.post('/api/chat-image', async (req, res) => {
  const ai = getGenAI({ apiVersion: 'v1', timeout: 30_000 });
  if (!ai) {
    res.status(503).json({
      error: 'gemini_not_configured',
      message: 'Follow-up image chat requires a server-side GEMINI_API_KEY in .env.',
    });
    return;
  }

  const parsed = parseDataUrl(req.body?.imageDataUrl);
  const question = String(req.body?.question || '').trim().slice(0, 500);
  if (!parsed || !question) {
    res.status(400).json({ error: 'Both imageDataUrl and question are required.' });
    return;
  }

  const settingMode = req.body?.settingMode === 'hostel' ? 'hostel' : 'home';
  const analysisSummary = req.body?.analysisSummary
    ? String(req.body.analysisSummary).slice(0, 600)
    : '';
  const history = Array.isArray(req.body?.history)
    ? req.body.history
        .slice(-6)
        .map((m) => `${m.role === 'assistant' ? 'Assistant' : 'Student'}: ${String(m.text || '').slice(0, 300)}`)
        .join('\n')
    : '';

  const prompt = `You are EcoAssist AI helping a student in a ${settingMode} setting troubleshoot the sustainability issue in this image.
Initial image analysis summary: ${analysisSummary || 'None provided'}
${history ? `Recent conversation:\n${history}\n` : ''}
Student follow-up question: ${question}

Rules:
- Answer concisely in 2-4 practical sentences focused on this image.
- Stay honest about what is NOT visible in the image; do not invent hidden details or numeric savings (no fake litres, kWh, or CO2 numbers).
- Keep suggestions realistic for a ${settingMode} setting.`;

  const startTime = performance.now();
  try {
    const interaction = await ai.interactions.create({
      model: VISION_MODEL,
      input: [
        { type: 'image', mime_type: parsed.mimeType, data: parsed.data },
        { type: 'text', text: prompt },
      ],
      store: false,
    });
    res.json({
      answer: interaction.output_text || 'I could not generate a follow-up answer for that question.',
      latencyMs: Math.round(performance.now() - startTime),
    });
  } catch (err) {
    console.error('[/api/chat-image] Error:', err?.message || err);
    res.status(502).json({
      error: 'image_chat_failed',
      message: `Image follow-up failed: ${err?.message || 'Unexpected Gemini API error.'}`,
    });
  }
});

/**
 * Animate an image into a short video using Gemini Omni 1.2 Flash (Interactions API).
 * Uses natural-language image binding (no deprecated tags).
 */
app.post('/api/animate-video', async (req, res) => {
  const ai = getGenAI({ apiVersion: 'v1', timeout: 300_000 });
  if (!ai) {
    res.status(503).json({
      error: 'gemini_not_configured',
      message:
        'Image-to-video animation requires a server-side GEMINI_API_KEY in .env with Gemini Omni 1.2 Flash access.',
    });
    return;
  }

  const parsed = parseDataUrl(req.body?.imageDataUrl);
  if (!parsed) {
    res.status(400).json({ error: 'Invalid image payload. Expected PNG, JPEG, or WebP data URL.' });
    return;
  }

  const userPrompt =
    String(req.body?.prompt || '').trim().slice(0, 400) ||
    'Gentle natural motion: sunlight shimmers, leaves sway softly in the breeze, and the water ripples smoothly in a single continuous shot.';
  const rawDuration = Number(req.body?.duration || 5);
  const duration = Math.min(10, Math.max(3, Math.round(rawDuration)));
  const aspectRatio = req.body?.aspectRatio === '9:16' ? '9:16' : '16:9';

  const startTime = performance.now();
  try {
    const interaction = await ai.interactions.create({
      model: VIDEO_MODEL,
      input: [
        { type: 'image', mime_type: parsed.mimeType, data: parsed.data },
        {
          type: 'text',
          text: `Use this image as the starting frame. In a single unbroken shot, ${userPrompt}`,
        },
      ],
      response_format: {
        type: 'video',
        aspect_ratio: aspectRatio,
        duration_seconds: duration,
      },
    });

    const videoOutput = interaction.output_video;
    if (!videoOutput?.data) {
      res.status(502).json({
        error: 'empty_video_output',
        message:
          'No video stream was returned by Gemini Omni 1.2 Flash. This may be due to account tier, quota, or regional availability.',
      });
      return;
    }

    res.json({
      videoDataUrl: `data:${videoOutput.mime_type || 'video/mp4'};base64,${videoOutput.data}`,
      mimeType: videoOutput.mime_type || 'video/mp4',
      durationSeconds: duration,
      aspectRatio,
      latencyMs: Math.round(performance.now() - startTime),
      model: VIDEO_MODEL,
    });
  } catch (err) {
    console.error('[/api/animate-video] Error:', err?.message || err);
    res.status(502).json({
      error: 'video_failed',
      message: `Video generation failed: ${err?.message || 'Check API key tier and Omni 1.2 Flash access.'}`,
    });
  }
});

/**
 * Mint a short-lived v1beta ephemeral token for Gemini 4 Live voice conversations
 * so the real GEMINI_API_KEY never leaves the server.
 */
app.post('/api/live-token', async (req, res) => {
  const ai = getGenAI({ apiVersion: 'v1beta', timeout: 15_000 });
  if (!ai) {
    res.status(503).json({
      error: 'gemini_not_configured',
      message:
        'Gemini Live voice requires a server-side GEMINI_API_KEY in .env. Using browser speech fallback when available.',
    });
    return;
  }

  const settingMode = req.body?.settingMode === 'hostel' ? 'hostel' : 'home';
  const systemInstruction = `You are EcoAssist AI, a calm, friendly sustainability voice companion for a student in a ${settingMode} setting.
Keep spoken replies concise (1 to 3 short sentences) and natural for conversation.
Answer ONLY from the Knowledge Base below. Never invent numeric savings (litres, kWh, or CO2).
If a question is outside the knowledge base, say so honestly and suggest the five topics: water, electricity, waste, recycling, and climate change.

KNOWLEDGE BASE:
${kbContextText}${memoryPromptBlock}`;

  try {
    const expireTime = new Date(Date.now() + 10 * 60 * 1000).toISOString();
    const newSessionExpireTime = new Date(Date.now() + 2 * 60 * 1000).toISOString();

    const token = await ai.authTokens.create({
      config: {
        uses: 1,
        expireTime,
        newSessionExpireTime,
        liveConnectConstraints: {
          model: LIVE_MODEL,
          config: {
            responseModalities: ['AUDIO'],
            systemInstruction: {
              parts: [{ text: systemInstruction }],
            },
            inputAudioTranscription: {},
            outputAudioTranscription: {},
          },
        },
      },
    });

    res.json({
      token: token.name,
      model: LIVE_MODEL,
      expireTime,
      settingMode,
    });
  } catch (err) {
    console.error('[/api/live-token] Error:', err?.message || err);
    res.status(502).json({
      error: 'live_token_failed',
      message: `Unable to mint Live API token: ${err?.message || 'Unexpected error.'}`,
    });
  }
});

// Serve built frontend in production
const DIST_DIR = path.join(ROOT_DIR, 'dist');
if (fs.existsSync(DIST_DIR)) {
  app.use(express.static(DIST_DIR));
  app.get('/{*splat}', (_req, res) => {
    res.sendFile(path.join(DIST_DIR, 'index.html'));
  });
}

app.listen(PORT, () => {
  const geminiStatus = getApiKey() ? 'configured' : 'NOT SET';
  const groqStatus = getGroqApiKey() ? `configured (${GROQ_CHAT_MODEL})` : 'NOT SET';
  console.log(`EcoAssist AI server listening on http://localhost:${PORT}`);
  console.log(`Chat provider: ${getChatProvider()} | GEMINI_API_KEY: ${geminiStatus} | GROQ_API_KEY: ${groqStatus}`);
});
