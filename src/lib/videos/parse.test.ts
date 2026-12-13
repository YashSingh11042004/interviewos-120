import { describe, expect, it } from "vitest";
import { embedUrl, parseYouTubeId, watchUrl } from "./parse";

const ID = "dQw4w9WgXcQ";
describe("parseYouTubeId", () => {
  it.each([
    `https://www.youtube.com/watch?v=${ID}`,
    `https://www.youtube.com/watch?feature=share&v=${ID}&t=30s`,
    `https://youtu.be/${ID}?si=abc`,
    `https://m.youtube.com/watch?v=${ID}`,
    `https://www.youtube.com/embed/${ID}`,
    `https://www.youtube-nocookie.com/embed/${ID}`,
    `https://www.youtube.com/shorts/${ID}`,
    `youtube.com/watch?v=${ID}`,
    `  ${ID}  `,
  ])("parses %s", (u) => expect(parseYouTubeId(u)).toBe(ID));
  it.each(["", "hello", "https://example.com/watch?v=" + ID, "https://www.youtube.com/watch?v=short", "https://www.youtube.com/"])(
    "rejects %s", (u) => expect(parseYouTubeId(u)).toBeNull());
  it("builds urls", () => {
    expect(embedUrl(ID)).toBe(`https://www.youtube-nocookie.com/embed/${ID}`);
    expect(watchUrl(ID)).toBe(`https://www.youtube.com/watch?v=${ID}`);
  });
});
