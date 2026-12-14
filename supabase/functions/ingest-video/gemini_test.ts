import { assertEquals, assertThrows } from "@std/assert";
import {
  buildGeminiRequest,
  extractOutputText,
  parseIngestResult,
  toSeconds,
} from "./gemini.ts";

const concept = (overrides: Record<string, unknown> = {}) => ({
  title: "Sharding",
  summary: "Splitting data across machines.",
  start_s: 870,
  cards: [{
    front: "What is sharding?",
    back: "Splitting data across machines.",
  }],
  ...overrides,
});

Deno.test("toSeconds handles numbers and timestamp strings", () => {
  assertEquals(toSeconds(870), 870);
  assertEquals(toSeconds(12.9), 12);
  assertEquals(toSeconds("870"), 870);
  assertEquals(toSeconds("870s"), 870);
  assertEquals(toSeconds("14:30"), 870);
  assertEquals(toSeconds("1:02:03"), 3723);
  assertEquals(toSeconds(-5), null);
  assertEquals(toSeconds("soon"), null);
  assertEquals(toSeconds(null), null);
});

Deno.test("parseIngestResult keeps valid concepts and cards", () => {
  const result = parseIngestResult(
    JSON.stringify({ video_title: " DDIA ch. 6 ", concepts: [concept()] }),
  );
  assertEquals(result.video_title, "DDIA ch. 6");
  assertEquals(result.concepts, [concept()]);
});

Deno.test("parseIngestResult converts MM:SS timestamps", () => {
  const result = parseIngestResult(
    JSON.stringify({
      video_title: "x",
      concepts: [concept({ start_s: "14:30" })],
    }),
  );
  assertEquals(result.concepts[0].start_s, 870);
});

Deno.test("parseIngestResult drops bad concepts and cards, caps cards at 4", () => {
  const manyCards = Array.from(
    { length: 6 },
    (_, i) => ({ front: `Q${i}`, back: `A${i}` }),
  );
  const result = parseIngestResult(JSON.stringify({
    video_title: "x",
    concepts: [
      concept({ title: "  " }), // empty title
      concept({ start_s: "later" }), // unreadable time
      concept({ cards: [{ front: "Q", back: "" }] }), // no valid cards left
      "not an object",
      concept({
        title: "Kept",
        cards: [...manyCards, { front: "", back: "x" }],
      }),
    ],
  }));
  assertEquals(result.concepts.length, 1);
  assertEquals(result.concepts[0].title, "Kept");
  assertEquals(result.concepts[0].cards.length, 4);
});

Deno.test("parseIngestResult defaults a missing title", () => {
  const result = parseIngestResult(JSON.stringify({ concepts: [concept()] }));
  assertEquals(result.video_title, "Untitled video");
});

Deno.test("parseIngestResult throws when nothing usable comes back", () => {
  assertThrows(() => parseIngestResult("not json"), Error, "valid JSON");
  assertThrows(() => parseIngestResult("{}"), Error, "concepts array");
  assertThrows(
    () =>
      parseIngestResult(JSON.stringify({ concepts: [concept({ cards: [] })] })),
    Error,
    "no usable concepts",
  );
});

Deno.test("extractOutputText reads output_text or model_output steps", () => {
  assertEquals(extractOutputText({ output_text: '{"a":1}' }), '{"a":1}');
  assertEquals(
    extractOutputText({
      steps: [
        { type: "thought", content: [{ type: "text", text: "ignore me" }] },
        { type: "model_output", content: [{ type: "text", text: '{"a":' }] },
        { type: "model_output", content: [{ type: "text", text: "1}" }] },
      ],
    }),
    '{"a":1}',
  );
  assertThrows(() => extractOutputText({ steps: [] }), Error, "no text output");
  assertThrows(() => extractOutputText("nope"), Error, "not an object");
});

Deno.test("buildGeminiRequest sends the video, schema and store:false", () => {
  const req = buildGeminiRequest(
    "gemini-3.8-flash",
    "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
  );
  assertEquals(req.model, "gemini-3.8-flash");
  assertEquals(req.store, false);
  assertEquals(req.input[1], {
    type: "video",
    uri: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
  });
  assertEquals(req.response_format.mime_type, "application/json");
});
