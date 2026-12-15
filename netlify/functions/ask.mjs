function decodeEntities(str) {
  return str
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

export default async (req) => {
  if (req.method !== "POST") {
    return new Response("Method Not Allowed", { status: 405 });
  }

  const apiKey = (process.env.GEMINI_API_KEY || "").trim();
  if (!apiKey) {
    return Response.json({ error: "GEMINI_API_KEY is missing in Netlify environment variables." }, { status: 500 });
  }

  try {
    const { prompt, img, question, history } = await req.json();

    const match = prompt.match(/user\s*asks\s*:\s*(.*)$/is);
    const userQuery = (question || (match ? match[1] : prompt)).trim();
    const qLower = userQuery.toLowerCase();

    // 1. YouTube Link Generator
    const startsWithPlay = /^(?:can\s+you\s+|please\s+)?(?:play|listen\s+to)\s+/i.test(userQuery);
    const mentionsMusic =
      qLower.includes("youtube") ||
      /\b(music|songs?|tracks?|playlist|video)\b/.test(qLower) ||
      startsWithPlay;

    if (mentionsMusic) {
      const musicQuery = userQuery
        .replace(/\b(?:on\s+)?youtube\b/gi, "")
        .replace(/\b(?:can\s+you\s+|please\s+)?(?:give|send|get|find|show|generate)\s+(?:me\s+)?(?:the\s+|a\s+|some\s+|good\s+)?(?:music\s+|song\s+|video\s+)?links?(?:\s+for|\s+to)?\b/gi, "")
        .replace(/^(?:can\s+you\s+|please\s+)?(?:i\s+want\s+to\s+listen\s+to|i\s+wanna\s+listen\s+to|listen\s+to|play|search\s+for|find\s+me|find)\s+/i, "")
        .replace(/\bto\s+listen\s+to\b/gi, "")
        .replace(/\b(?:song|music|track|video)\s+link\b/gi, "")
        .replace(/[?.!,]+$/g, "")
        .replace(/\s+/g, " ")
        .trim();

      if (musicQuery && !/^(?:a|the|some|good|music|song|songs|track|tracks|video|playlist|link|links|for\s+me)$/i.test(musicQuery)) {
        const ytUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(musicQuery)}`;
        return Response.json({ text: `Here is your YouTube link for ${musicQuery}: ${ytUrl}` });
      }
      return Response.json({
        text: "Tell me a song, artist, or topic and I will generate a YouTube link for you!"
      });
    }

    // 2. Google News RSS Headlines (Global / World or India)
    if (qLower.includes("headline")) {
      const isGlobal = /\b(world|global|international|us|usa|uk)\b/.test(qLower);
      const rssUrl = isGlobal
        ? "https://news.google.com/rss?hl=en-US&gl=US&ceid=US:en"
        : "https://news.google.com/rss?hl=en-IN&gl=IN&ceid=IN:en";

      const rssRes = await fetch(rssUrl);
      const xml = await rssRes.text();
      const items = [...xml.matchAll(/<item>[\s\S]*?<title>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/gi)]
        .slice(0, 5)
        .map((m, i) => `${i + 1}. ${decodeEntities(m[1].trim())}`);

      if (items.length > 0) {
        return Response.json({ text: `Here are today's top headlines. ${items.join(". ")}` });
      }
      return Response.json({ text: "Sorry, I couldn't fetch the headlines right now." });
    }

    // 3. News Search Link Generator
    if (/\bnews\b/.test(qLower)) {
      const topicMatch = qLower.match(/(?:specific\s+news|news\s+links?|links?\s+to\s+news|news)\s+(?:about|on|for|regarding|of)\s+(.+)/i);
      const strippedTopic = userQuery
        .replace(/^(?:can\s+you\s+|please\s+)?(?:get|show|give|find|search|generate)?\s*(?:me\s+)?(?:specific\s+news|news\s+links?|links?\s+to\s+news)\s*/i, "")
        .replace(/[?.!,]+$/g, "")
        .trim();

      const topic = topicMatch ? topicMatch[1].replace(/[?.!,]+$/g, "").trim() : strippedTopic;

      if (qLower.includes("specific") || topicMatch) {
        if (topic && topic.toLowerCase() !== "news") {
          const newsUrl = `https://news.google.com/search?q=${encodeURIComponent(topic)}`;
          return Response.json({ text: `Here is your news link for ${topic}: ${newsUrl}` });
        }
        return Response.json({ text: "Sure! Say news about followed by your topic, for example, news about space." });
      }
      return Response.json({
        text: "Do you want today's headlines or news about a specific topic?"
      });
    }

    // 4. Multi-Turn Vision Conversation with Short-Term Memory
    const contents = [];
    if (Array.isArray(history) && history.length > 0) {
      history.slice(-8).forEach((item) => {
        if (item && item.text) {
          contents.push({
            role: item.role === "user" ? "user" : "model",
            parts: [{ text: item.text }]
          });
        }
      });
    }

    const currentParts = [{ text: prompt }];
    if (img) {
      currentParts.push({ inlineData: { mimeType: "image/jpeg", data: img } });
    }

    contents.push({
      role: "user",
      parts: currentParts
    });

    const res = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey
      },
      body: JSON.stringify({ contents })
    });

    const data = await res.json();
    if (!res.ok || data.error) {
      const msg = data.error ? data.error.message : `HTTP ${res.status}`;
      return Response.json({ error: msg }, { status: res.status });
    }

    const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || "I didn't catch that. Could you say it again?";
    return Response.json({ text });
  } catch (err) {
    return Response.json({ error: err.message }, { status: 500 });
  }
};
