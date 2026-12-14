// ingest-video: YouTube URL -> Gemini -> concepts + cards saved for the signed-in user.
//
// POST { "url": "https://www.youtube.com/watch?v=..." }
//  -> 202 { source_id }  (processing continues in the background)
//  -> 400 bad link, 409 already added, 401 not signed in (handled by withSupabase)
//
// All database writes use ctx.supabase, which is scoped to the caller, so RLS applies.

import "@supabase/functions-js/edge-runtime.d.ts";
import { withSupabase } from "@supabase/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { canonicalYouTubeUrl, parseYouTubeId } from "./youtube.ts";
import {
  buildGeminiRequest,
  DEFAULT_GEMINI_MODEL,
  extractOutputText,
  GEMINI_ENDPOINT,
  parseIngestResult,
} from "./gemini.ts";

const GEMINI_TIMEOUT_MS = 140_000;

// Supabase's runtime provides EdgeRuntime.waitUntil, but its type isn't picked up
// by `deno check` from the import above. Namespaces merge, so this is safe either way.
declare namespace EdgeRuntime {
  function waitUntil<T>(promise: Promise<T>): Promise<T>;
}

export default {
  fetch: withSupabase({ auth: "user" }, async (req, ctx) => {
    if (req.method !== "POST") {
      return Response.json({ error: "Use POST" }, { status: 405 });
    }

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return Response.json({ error: "Body must be JSON" }, { status: 400 });
    }
    const rawUrl = (body as { url?: unknown })?.url;
    const videoId = typeof rawUrl === "string" ? parseYouTubeId(rawUrl) : null;
    if (!videoId) {
      return Response.json({ error: "That isn't a YouTube video link" }, {
        status: 400,
      });
    }

    const videoUrl = canonicalYouTubeUrl(videoId);
    const { data: source, error } = await ctx.supabase
      .from("sources")
      .insert({ url: videoUrl, youtube_id: videoId, status: "processing" })
      .select("id")
      .single();

    if (error) {
      if (error.code === "23505") {
        return Response.json({ error: "You've already added this video" }, {
          status: 409,
        });
      }
      console.error("insert source failed", error);
      return Response.json({ error: "Could not save the video" }, {
        status: 500,
      });
    }

    // Reply now; Gemini can take a minute. The app watches sources.status.
    EdgeRuntime.waitUntil(processVideo(ctx.supabase, source.id, videoUrl));
    return Response.json({ source_id: source.id }, { status: 202 });
  }),
};

async function processVideo(
  supabase: SupabaseClient,
  sourceId: string,
  videoUrl: string,
): Promise<void> {
  try {
    const apiKey = Deno.env.get("GEMINI_API_KEY");
    if (!apiKey) throw new Error("GEMINI_API_KEY is not set");
    const model = Deno.env.get("GEMINI_MODEL") || DEFAULT_GEMINI_MODEL;

    const res = await fetch(GEMINI_ENDPOINT, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify(buildGeminiRequest(model, videoUrl)),
      signal: AbortSignal.timeout(GEMINI_TIMEOUT_MS),
    });
    if (!res.ok) {
      throw new Error(
        `Gemini error ${res.status}: ${(await res.text()).slice(0, 300)}`,
      );
    }

    const result = parseIngestResult(extractOutputText(await res.json()));

    const conceptRows = result.concepts.map((c) => ({
      id: crypto.randomUUID(),
      source_id: sourceId,
      title: c.title,
      summary: c.summary,
      start_s: c.start_s,
    }));
    const cardRows = result.concepts.flatMap((c, i) =>
      c.cards.map((card) => ({
        concept_id: conceptRows[i].id,
        front: card.front,
        back: card.back,
      }))
    );

    const conceptsInsert = await supabase.from("concepts").insert(conceptRows);
    if (conceptsInsert.error) {
      throw new Error(`Saving concepts: ${conceptsInsert.error.message}`);
    }

    const cardsInsert = await supabase.from("cards").insert(cardRows);
    if (cardsInsert.error) {
      throw new Error(`Saving cards: ${cardsInsert.error.message}`);
    }

    const done = await supabase
      .from("sources")
      .update({ status: "done", title: result.video_title, error: null })
      .eq("id", sourceId);
    if (done.error) throw new Error(`Updating status: ${done.error.message}`);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("ingest failed", sourceId, message);
    // Remove partial results (cards cascade from concepts), then mark failed.
    await supabase.from("concepts").delete().eq("source_id", sourceId);
    await supabase
      .from("sources")
      .update({ status: "failed", error: message.slice(0, 500) })
      .eq("id", sourceId);
  }
}
