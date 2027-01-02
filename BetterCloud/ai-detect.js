// BetterCloud: does the uploader say this track is AI-made?
// SoundCloud has no "AI" flag, so this reads what the uploader wrote: title, name, tags, genre,
// description. It cannot hear AI. Loaded in both worlds (ai-page.js and extras.js use it).
//
// Traps it avoids: "suno" is Hindi for "listen", "ai" is Vietnamese for "who" and also a Japanese
// singer's name, and plenty of people write "no AI used".
(() => {
  if (globalThis.__bcLikesOnly) return;   // mode.js
  const TOOLS = "suno|udio|eleven ?music|riffusion|mureka|sonauto|musicgen|stable ?audio";
  const NOT_AI = /\b(?:no|not|non|never|without|zero|anti|against|isn['’]?t|wasn['’]?t|fuck|hate|stop|ban|0 ?%)[\s-]+(?:an?\s+|any\s+|made\s+(?:by|with)\s+|generated\s+(?:by|with)\s+|use\s+of\s+|using\s+)*a\.?i\b\.?(?:[\s-]+(?:generated|made|music|songs?|slop|used|was used|involved))?|\bai[\s-]free\b/gi;

  // Clear statements: trusted anywhere, including descriptions.
  const CLEAR = [
    /\bai[\s-]+(?:music[\s-]+)?generated\b/i, /\bai-made\b/i,
    /\bgenerated\s+(?:by|with|using|via|in)\s+(?:an?\s+)?(?:ai\b|artificial intelligence)/i,
    /\b(?:made|created|composed|produced|written|sung|performed)\s+(?:entirely\s+|fully\s+)?(?:with|using|via)\s+(?:the\s+)?(?:ai\b|artificial intelligence)/i,
    /\b(?:made|created|composed|produced|sung|performed)\s+(?:entirely\s+|fully\s+)?by\s+(?:an\s+)?(?:AI\b|artificial intelligence)/,
    new RegExp(`\\b(?:made|created|generated|composed|produced)\\s+(?:with|using|via|by|on|in)\\s+(?:the\\s+)?(?:ai\\s+)?#?(?:${TOOLS})\\b`, "i"),
    /\b(?:suno|udio|riffusion|mureka)\.(?:com|ai)\b/i, /suno[\s-]*ai\b/i, /\budio[\s-]*ai\b/i, /\b(?:suno|udio)\s*v\d/i
  ];
  // Shorter hints: only trusted in a title, artist name or genre.
  const SHORT = [
    /\bai[\s-]+(?:music|song|cover|vocals?|voice|slop|assisted)\b/i,
    /\bAI[\s-]+(?:[Rr]emix|[Vv]ersion|VERSION|[Mm]ix|[Bb]and|[Bb]eat|[Aa]rtist|[Ss]inger)\b/, /\b(?:[Cc]over|COVER|[Ss]ong|[Mm]usic|[Rr]emix|[Vv]ocals?)\s+AI\b/,
    /[[(]\s*(?:made (?:by|with) )?#?(?:AI|A\.I\.|suno|udio|Suno|Udio|SUNO|UDIO)\s*[\])]/, /\ba\.i\.?\s+(?:music|song|cover|generated)/i
  ];
  const TAGS = new Set(("aimusic aigenerated aigeneratedmusic aisong aisongs aicover aicovers aivocals aivoice aiassisted aimade madewithai " +
    "madebyai generatedbyai aislop generativeai artificialintelligence artificialintelligencemusic sunoai sunomusic sunoaimusic madewithsuno " +
    "udio udioai udiomusic madewithudio elevenmusic riffusion mureka aimusicgenerator aisonggenerator").split(" "));
  const HINDI = /[\u0900-\u097F]|\b(?:na|hindi|bollywood|urdu|punjabi|dil|meri|mere|jaan|sajna|arijit)\b/i;

  const clean = (s) => String(s || "").slice(0, 6000).replace(/_/g, " ").replace(NOT_AI, " ");
  const splitTags = (s) => (String(s || "").match(/"[^"]*"|\S+/g) || []).map((t) => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ""));

  // t: { title, user, tags, genre, description } → short reason, or "" when nothing says AI
  globalThis.__bcAiReason = (t) => {
    const names = [t.title, t.user, t.genre].map(clean);
    for (const n of names) if ([...CLEAR, ...SHORT].some((r) => r.test(n))) return "title or name";
    const tags = [...splitTags(t.tags), String(t.genre || "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "")];
    const denied = NOT_AI.test([t.title, t.description].join(" ")); NOT_AI.lastIndex = 0;
    if (!denied && tags.some((g) => TAGS.has(g))) return "tags";
    // "ai" alone is also a Portuguese/Vietnamese word: it must be written #ai or AI, and not sit in all-caps lyrics
    if (!denied && /\p{Ll}/u.test(t.tags || "") && !/[ăđơưạ-ỹ]/i.test([t.title, t.tags].join(" ")) && /(?:^|[\s"])(?:#ai|#?AI|A\.I\.)(?=[\s",]|$)/.test(String(t.tags || ""))) return "tags";
    if (tags.includes("suno") && !HINDI.test([t.title, t.tags, t.genre].join(" "))) return "tags";
    const d = clean(t.description);
    return CLEAR.some((r) => r.test(d)) ? "description" : "";
  };
})();
