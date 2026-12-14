import { assertEquals } from "@std/assert";
import { canonicalYouTubeUrl, parseYouTubeId } from "./youtube.ts";

const ID = "dQw4w9WgXcQ";

Deno.test("parses the common YouTube link formats", () => {
  const links = [
    `https://www.youtube.com/watch?v=${ID}`,
    `https://youtube.com/watch?v=${ID}&t=870s`,
    `https://m.youtube.com/watch?v=${ID}`,
    `https://youtu.be/${ID}`,
    `https://youtu.be/${ID}?si=abc123`,
    `https://www.youtube.com/shorts/${ID}`,
    `https://www.youtube.com/embed/${ID}`,
    `https://www.youtube.com/live/${ID}`,
    `  https://www.youtube.com/watch?v=${ID}  `,
  ];
  for (const link of links) {
    assertEquals(parseYouTubeId(link), ID, link);
  }
});

Deno.test("rejects links that aren't YouTube videos", () => {
  const bad = [
    "",
    "not a url",
    `ftp://youtube.com/watch?v=${ID}`,
    `https://vimeo.com/${ID}`,
    `https://notyoutube.com/watch?v=${ID}`,
    `https://youtube.com.evil.com/watch?v=${ID}`,
    "https://www.youtube.com/watch?v=tooShort",
    "https://www.youtube.com/watch",
    "https://www.youtube.com/@somechannel",
    "https://youtu.be/",
  ];
  for (const link of bad) {
    assertEquals(parseYouTubeId(link), null, link);
  }
});

Deno.test("canonical URL format", () => {
  assertEquals(
    canonicalYouTubeUrl(ID),
    `https://www.youtube.com/watch?v=${ID}`,
  );
});
