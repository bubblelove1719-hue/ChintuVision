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

    // Ignore passive statements like "I am listening to YouTube music"
    const isPassiveStatement = /^(?:i\s+am|i'm|im|we\s+are|we're)\s+(?:currently\s+|just\s+)?(?:listening|watching|hearing)\b/i.test(userQuery);

    // Detect recommendation, "what are new movies", or mood-based song requests
    const isRecommendationOrMood =
      !isPassiveStatement &&
      (
        /\b(?:recommend|suggest|what\s+are|which\s+are|best|top|latest|new|upcoming)\b.*\b(?:movies?|films?|songs?|music|tracks?|playlist|channels?)\b/i.test(userQuery) ||
        /\b(?:movies?|films?|songs?|music|tracks?|playlist|channels?)\b.*\b(?:recommend|suggest|latest|new|upcoming)\b/i.test(userQuery) ||
        /\b(?:feeling|feel|mood)\b.*\b(?:sad|down|depressed|lonely|heartbroken|happy|excited|chill|relaxed|stressed|romantic|angry|bored)\b.*\b(?:songs?|music|tracks?|playlist|movies?|suggest|recommend|play)\b/i.test(userQuery) ||
        /\b(?:suggest|recommend|play)\b.*\b(?:sad|happy|romantic|party|chill|lofi|devotional|workout)\s+(?:songs?|music|tracks?|playlist|movies?)\b/i.test(userQuery)
      );

    // 1. Direct YouTube, Music, News/New Channel & Movie Link Generator
    const isDirectMediaRequest =
      !isPassiveStatement &&
      !isRecommendationOrMood &&
      (
        /^(?:can\s+you\s+|could\s+you\s+|please\s+)?(?:play|search\s+youtube\s+for|open\s+youtube\s+for|find\s+on\s+youtube)\s+/i.test(userQuery) ||
        /\b(?:give|send|get|find|show|open|share|generate)\b.*\b(?:youtube|music|song|songs|track|tracks|playlist|video|movie|movies|film|trailer|new\s+channel|news\s+channel|channel)\b.*\b(?:link|links|url|on\s+youtube)?\b/i.test(userQuery) ||
        /\b(?:link|links)\s+(?:to|for)\s+(?:a\s+|the\s+)?(?:youtube|music|song|songs|movie|movies|trailer|new\s+channel|news\s+channel|channel)\b/i.test(userQuery) ||
        /\bon\s+youtube\b/i.test(userQuery)
      );

    if (isDirectMediaRequest) {
      const mediaQuery = userQuery
        .replace(/\b(?:on\s+)?youtube\b/gi, "")
        .replace(/\b(?:can\s+you\s+|could\s+you\s+|please\s+)?(?:give|send|get|find|show|open|share|generate)\s+(?:me\s+)?(?:the\s+|a\s+|some\s+|good\s+)?(?:music\s+|song\s+|video\s+|movie\s+|news\s+channel\s+|new\s+channel\s+|channel\s+)?links?(?:\s+for|\s+to)?\b/gi, "")
        .replace(/^(?:can\s+you\s+|could\s+you\s+|please\s+)?(?:i\s+want\s+to\s+listen\s+to|i\s+wanna\s+listen\s+to|listen\s+to|play|search\s+for|search|find\s+me|find|watch)\s+/i, "")
        .replace(/\bto\s+(?:listen\s+to|watch)\b/gi, "")
        .replace(/\b(?:song|music|track|video|movie|channel)\s+link\b/gi, "")
        .replace(/[?.!,]+$/g, "")
        .replace(/\s+/g, " ")
        .trim();

      if (mediaQuery && !/^(?:a|the|some|good|music|song|songs|track|tracks|video|playlist|movie|movies|channel|new\s+channel|news\s+channel|link|links|for\s+me)$/i.test(mediaQuery)) {
        const ytUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(mediaQuery)}`;
        return Response.json({ text: `Here is your YouTube link for ${mediaQuery}: ${ytUrl}` });
      }
      return Response.json({
        text: "Tell me the song, movie, or channel name and I will create a YouTube link for you!"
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

    // 3. Specific Google News Search Link Generator (ignores "news channel", which goes to YouTube)
    if (/\bnews\b/.test(qLower) && !/\bnews\s+channel\b/.test(qLower)) {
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

    // 4. Multi-Turn Vision Conversation + Smart Media/Mood Recommendations
    let finalPrompt = prompt;
    if (isRecommendationOrMood) {
      finalPrompt +=
        ` MEDIA & MOOD RECOMMENDATION RULE: Recommend 2 to 3 specific song, movie, or channel titles that match the user's request or emotional mood in 1 to 2 short spoken sentences (no markdown, no asterisks, no emojis). At the very end of your response, append a single clean YouTube search URL in this exact format: https://www.youtube.com/results?search_query=YOUR+URL+ENCODED+QUERY`;
    }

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

    const currentParts = [{ text: finalPrompt }];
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
