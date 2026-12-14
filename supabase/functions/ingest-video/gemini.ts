// Gemini request building + response validation. Pure functions (no network),
// so they can be unit-tested without an API key.

export const GEMINI_ENDPOINT =
  "https://generativelanguage.googleapis.com/v1beta/interactions";
export const DEFAULT_GEMINI_MODEL = "gemini-3.8-flash";

export interface CardOut {
  front: string;
  back: string;
}

export interface ConceptOut {
  title: string;
  summary: string;
  start_s: number;
  cards: CardOut[];
}

export interface IngestResult {
  video_title: string;
  concepts: ConceptOut[];
}

const MAX_CONCEPTS = 30;
const MAX_CARDS_PER_CONCEPT = 4;

/** JSON Schema Gemini must follow. */
export const RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    video_title: { type: "string" },
    concepts: {
      type: "array",
      items: {
        type: "object",
        properties: {
          title: { type: "string" },
          summary: { type: "string" },
          start_s: {
            type: "integer",
            description:
              "Seconds from the start of the video where this concept is explained",
          },
          cards: {
            type: "array",
            items: {
              type: "object",
              properties: {
                front: { type: "string" },
                back: { type: "string" },
              },
              required: ["front", "back"],
            },
          },
        },
        required: ["title", "summary", "start_s", "cards"],
      },
    },
  },
  required: ["video_title", "concepts"],
} as const;

export const PROMPT = `You are helping someone learn from this video.
Identify the key concepts it teaches, in the order they appear.
For each concept give:
- title: a short name (max ~8 words)
- summary: 1-3 sentences in your own words
- start_s: the time in SECONDS from the start of the video where the concept is explained
- cards: 2-4 flashcards (front = a question, back = a short answer) that test understanding, not trivia
Also return video_title: the video's title.
Only include concepts actually covered in the video.`;

/** Request body for the Gemini Interactions API. */
export function buildGeminiRequest(model: string, videoUrl: string) {
  return {
    model,
    store: false, // don't keep our requests on Google's side
    input: [
      { type: "text", text: PROMPT },
      { type: "video", uri: videoUrl },
    ],
    response_format: {
      type: "text",
      mime_type: "application/json",
      schema: RESPONSE_SCHEMA,
    },
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Pulls the model's text out of an Interactions API response. */
export function extractOutputText(response: unknown): string {
  if (!isRecord(response)) throw new Error("Gemini response is not an object");

  if (typeof response.output_text === "string" && response.output_text.trim()) {
    return response.output_text;
  }

  const texts: string[] = [];
  const steps = Array.isArray(response.steps) ? response.steps : [];
  for (const step of steps) {
    if (!isRecord(step) || step.type !== "model_output") continue;
    const content = Array.isArray(step.content) ? step.content : [];
    for (const part of content) {
      if (
        isRecord(part) && part.type === "text" && typeof part.text === "string"
      ) {
        texts.push(part.text);
      }
    }
  }

  const text = texts.join("");
  if (!text.trim()) throw new Error("Gemini response contained no text output");
  return text;
}

/** "870", 870, "14:30", "1:02:03" -> seconds. Returns null if unreadable. */
export function toSeconds(value: unknown): number | null {
  if (typeof value === "number") {
    return Number.isFinite(value) && value >= 0 ? Math.floor(value) : null;
  }
  if (typeof value !== "string") return null;
  const s = value.trim();
  if (/^\d+(\.\d+)?s?$/.test(s)) return Math.floor(parseFloat(s));
  if (/^\d{1,2}(:\d{1,2}){1,2}$/.test(s)) {
    return s.split(":").reduce((total, part) => total * 60 + Number(part), 0);
  }
  return null;
}

function cleanText(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * Parses and validates Gemini's JSON. Drops malformed concepts/cards instead of
 * failing the whole video; throws only if nothing usable is left.
 */
export function parseIngestResult(text: string): IngestResult {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("Gemini did not return valid JSON");
  }
  if (!isRecord(data) || !Array.isArray(data.concepts)) {
    throw new Error("Gemini JSON is missing a concepts array");
  }

  const concepts: ConceptOut[] = [];
  for (const raw of data.concepts.slice(0, MAX_CONCEPTS)) {
    if (!isRecord(raw)) continue;
    const title = cleanText(raw.title);
    const summary = cleanText(raw.summary);
    const start_s = toSeconds(raw.start_s);
    if (!title || !summary || start_s === null) continue;

    const cards: CardOut[] = [];
    const rawCards = Array.isArray(raw.cards) ? raw.cards : [];
    for (const card of rawCards) {
      if (!isRecord(card)) continue;
      const front = cleanText(card.front);
      const back = cleanText(card.back);
      if (front && back) cards.push({ front, back });
      if (cards.length === MAX_CARDS_PER_CONCEPT) break;
    }
    if (cards.length === 0) continue;

    concepts.push({ title, summary, start_s, cards });
  }

  if (concepts.length === 0) {
    throw new Error("Gemini returned no usable concepts");
  }

  return {
    video_title: cleanText(data.video_title) ?? "Untitled video",
    concepts,
  };
}
