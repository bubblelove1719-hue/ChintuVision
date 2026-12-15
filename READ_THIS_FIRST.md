# OpenRuhi — READ THIS FIRST

**Created by Chintu** (`github.com/bubblelove1719-hue/ChintuVision`)

Welcome to **OpenRuhi**, an open-source visual and voice AI assistant built to run smoothly in everyday desktop and mobile browsers without heavy hardware requirements or mandatory video-server bills.

---

## Part 1: Run OpenRuhi Free With Your Own Gemini API Key

Anyone can fork **OpenRuhi** and deploy a private copy in a few minutes using Google's free Gemini API tier:

1. **Fork the Repository:**
   * Open `github.com/bubblelove1719-hue/ChintuVision` and click **Fork** to copy the project into your own GitHub account.
2. **Create a Free Gemini API Key in Google AI Studio:**
   * Sign in at [Google AI Studio](https://aistudio.google.com/) with a Google account.
   * Open **Dashboard → API Keys** from the left menu (if you already use Google Cloud and do not see a project listed, open **Dashboard → Projects → Import projects** first).
   * Click **Create API key** to generate a Gemini-scoped authorization key, then copy and store it safely.
3. **Deploy on Netlify:**
   * Sign in to [Netlify](https://app.netlify.com/), choose **Add new site → Import an existing project**, and select your forked repository.
   * Go to **Site configuration → Environment variables**, click **Add a variable**, set the **Key** to `GEMINI_API_KEY`, and paste your API key as the **Value**.
   * Trigger a deploy, open your live Netlify URL, and tap anywhere on the screen to wake Ruhi. *(Your key stays on the server side inside `netlify/functions/ask.mjs` and is not exposed in browser code.)*

---

## Part 2: Optional Upgrade — Use Your Own Photo for a Photorealistic Talking Face (Like Nuance's Nora or Emma)

Out of the box, **OpenRuhi** uses a **layered 2D digital portrait with synced red lips** paired with your browser's native Web Speech engine (`window.speechSynthesis`). That keeps replies fast, avoids per-minute video rendering charges, and prevents laptop overheating.

If you want a **photorealistic human face** animated from your own portrait photo—similar to commercial assistants like Nuance's Nora or Emma—you can connect a paid real-time streaming avatar API such as **HeyGen LiveAvatar** or **D-ID**:

1. **Prepare Your Portrait & Avatar API Key:**
   * Create an account with your chosen real-time avatar provider, upload a clear front-facing portrait photo (or custom avatar), and generate an API key.
   * Add that key in Netlify under **Site configuration → Environment variables** as `AVATAR_API_KEY`.
2. **Connect the Backend (`netlify/functions/ask.mjs`):**
   * After `gemini-2.5-flash` generates Ruhi's text response, send that text and your portrait/avatar ID to your provider's real-time talk or WebRTC streaming endpoint to obtain a live video stream or clip URL.
3. **Swap the Frontend Display (`index.html`):**
   * Replace the inline `<svg>` portrait inside `.avatar-inner` with an HTML5 `<video autoplay playsinline>` element attached to your avatar stream.
4. **Cost & Latency Trade-Offs to Expect:**
   * Cloud video avatars typically bill per minute or credit and introduce roughly **300 ms to 2–3 seconds** of extra network rendering delay per turn, whereas OpenRuhi's built-in 2D red-lip engine responds immediately at no extra cost.
