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
    return Response.json({ error: "GEMINI_API_KEY is missing in Netlify settings." }, { status: 500 });
  }

  try {
    const { prompt, img } = await req.json();

    // Extract the user's spoken words from the end of the prompt
    const match = prompt.match(/(?:user|question|transcript|said)\s*:\s*(.*)$/is);
    const userQuery = (match ? match[1] : prompt.slice(-200)).trim();
    const qLower = userQuery.toLowerCase();

    // 1. Read live headlines via free Google News RSS
    if (qLower.includes("headline")) {
      const rssRes = await fetch("https://news.google.com/rss?hl=en-IN&gl=IN&ceid=IN:en");
      const xml = await rssRes.text();
      const items = [...xml.matchAll(/<item>[\s\S]*?<title>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/gi)]
        .slice(0, 5)
        .map((m, i) => `${i + 1}. ${decodeEntities(m[1].trim())}`);

      if (items.length > 0) {
        return Response.json({ text: `Here are today's top headlines. ${items.join(". ")}` });
      }
      return Response.json({ text: "Sorry, I couldn't fetch the headlines right now." });
    }

    // 2. Generate links for specific news topics
    const topicMatch = qLower.match(/(?:specific\s+news|news\s+links?|links?\s+to\s+news|news)\s+(?:about|on|for|regarding|of)\s+(.+)/i);
    if (qLower.includes("specific") || qLower.includes("link") || topicMatch) {
      const fallbackTopic = userQuery
        .replace(/^(?:can you\s+|please\s+)?(?:get|show|give|find|search|generate)?\s*(?:me\s+)?(?:specific\s+news|news\s+links?|links?\s+to\s+news)\s*/i, "")
        .replace(/[?.!]+$/, "")
        .trim();

      const topic = topicMatch ? topicMatch[1].replace(/[?.!]+$/, "").trim() : fallbackTopic;

      if (topic && topic.toLowerCase() !== "news") {
        const newsUrl = `https://news.google.com/search?q=${encodeURIComponent(topic)}&hl=en-IN&gl=IN&ceid=IN:en`;
        return Response.json({ text: `Here is your news link for ${topic}: ${newsUrl}` });
      }
      return Response.json({ text: "Sure! Say 'news about' followed by your topic—for example, news about cricket." });
    }

    // 3. Initial prompt when user just says "news"
    if (/\bnews\b/.test(qLower)) {
      return Response.json({
        text: "Do you want headlines or specific news? I can only generate links to news or read you the headlines here."
      });
    }

    // 4. Normal vision & voice assistant response
    const res = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey
      },
      body: JSON.stringify({
        contents: [{
          parts: [
            { text: prompt },
            { inlineData: { mimeType: "image/jpeg", data: img } }
          ]
        }]
      })
    });

    const data = await res.json();
    if (!res.ok || data.error) {
      const msg = data.error ? data.error.message : `HTTP ${res.status}`;
      return Response.json({ error: `${msg} (Key starts with: ${apiKey.slice(0, 3)}, len: ${apiKey.length})` }, { status: res.status });
    }

    const text = data.candidates[0].content.parts[0].text.trim();
    return Response.json({ text });
  } catch (err) {
    return Response.json({ error: err.message }, { status: 500 });
  }
};
