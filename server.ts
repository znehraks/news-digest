import "dotenv/config";
import express from "express";
import { exec } from "child_process";
import { promisify } from "util";
import fs from "fs/promises";
import path from "path";
import * as cheerio from "cheerio";
import { randomUUID } from "crypto";

const execAsync = promisify(exec);

const PORT = parseInt(process.env.PORT || "3100", 10);
const BASE_URL = process.env.BASE_URL || `http://localhost:${PORT}`;
const OPENAI_API_KEY = process.env.OPENAI_API_KEY || "";
const RENDER_API_KEY = process.env.RENDER_API_KEY || "";

const FPS = 30;
const MIN_SLIDE_SEC = 5;
const PADDING_SEC = 0.5;

// ──────────────────────────────────────────────
// Job storage for async rendering
// ──────────────────────────────────────────────

interface RenderJob {
  status: 'rendering' | 'done' | 'error';
  progress?: string;
  callbackUrl?: string;
  result?: {
    videoUrl: string;
    fileName: string;
    fileSizeBytes: number;
    durationSeconds: number;
    renderTimeSeconds: number;
  };
  error?: string;
}

const jobs = new Map<string, RenderJob>();

// ──────────────────────────────────────────────
// TTS Korean pronunciation preprocessor
// ──────────────────────────────────────────────

function koreanizeTTS(text: string): string {
  const dict: Record<string, string> = {
    "GEMINI": "제미니", "Gemini": "제미니", "gemini": "제미니",
    "GPT-4o": "지피티 포오", "GPT-4": "지피티 포", "GPT-5": "지피티 파이브",
    "GPT": "지피티",
    "Claude": "클로드",
    "LLM": "엘엘엠",
    "API": "에이피아이",
    "OpenAI": "오픈에이아이",
    "GitHub": "깃허브", "Github": "깃허브",
    "Copilot": "코파일럿",
    "Cursor": "커서",
    "Anthropic": "앤쓰로픽",
    "Llama": "라마",
    "Mistral": "미스트랄",
    "Sora": "소라",
    "Perplexity": "퍼플렉시티",
    "Midjourney": "미드저니",
    "Figma": "피그마",
    "Vercel": "버셀",
    "Supabase": "수파베이스",
    "Next.js": "넥스트제이에스",
    "React": "리액트",
    "TypeScript": "타입스크립트",
    "JavaScript": "자바스크립트",
    "Python": "파이썬",
    "Docker": "도커",
    "Kubernetes": "쿠버네티스",
    "AWS": "에이더블유에스",
    "GCP": "지씨피",
    "Azure": "애저",
    "Grok": "그록",
    "DeepSeek": "딥시크",
    "NVIDIA": "엔비디아", "Nvidia": "엔비디아",
    "Tesla": "테슬라",
    "Hugging Face": "허깅페이스",
    "LangChain": "랭체인",
    "ChatGPT": "챗지피티",
    "Whisper": "위스퍼",
    "DALL-E": "달리",
    "Stable Diffusion": "스테이블 디퓨전",
    "MLOps": "엠엘옵스",
    "DevOps": "데브옵스",
    "CI/CD": "씨아이씨디",
    "SaaS": "사스",
    "B2B": "비투비",
    "B2C": "비투씨",
    "UI/UX": "유아이유엑스",
    "IoT": "아이오티",
    "AR": "에이알",
    "VR": "브이알",
    "XR": "엑스알",
  };

  let result = text;
  // Sort by key length descending so longer matches take priority
  const sorted = Object.entries(dict).sort((a, b) => b[0].length - a[0].length);
  for (const [en, kr] of sorted) {
    result = result.replaceAll(en, kr);
  }

  // Number ranges: "1~5" → "1에서 5"
  result = result.replace(/(\d+)~(\d+)/g, "$1에서 $2");

  return result;
}

const app = express();
app.use(express.json({ limit: "10mb" }));
app.use("/out", express.static(path.resolve("out")));

// Bearer token auth
function authMiddleware(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction,
) {
  if (!RENDER_API_KEY) {
    next();
    return;
  }
  const auth = req.headers.authorization;
  if (auth !== `Bearer ${RENDER_API_KEY}`) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  next();
}

// ──────────────────────────────────────────────
// OG Image extraction
// ──────────────────────────────────────────────

async function fetchOgImage(url: string): Promise<string | null> {
  try {
    const resp = await fetch(url, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36",
      },
      signal: AbortSignal.timeout(5000),
      redirect: "follow",
    });
    const html = await resp.text();
    const $ = cheerio.load(html);
    return $('meta[property="og:image"]').attr("content") || null;
  } catch {
    return null;
  }
}

async function downloadImage(
  url: string,
  filepath: string,
): Promise<boolean> {
  try {
    const resp = await fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0" },
      signal: AbortSignal.timeout(10000),
      redirect: "follow",
    });
    if (!resp.ok) return false;
    const buffer = Buffer.from(await resp.arrayBuffer());
    await fs.writeFile(filepath, buffer);
    return true;
  } catch {
    return false;
  }
}

// ──────────────────────────────────────────────
// TTS via OpenAI
// ──────────────────────────────────────────────

async function generateTTS(text: string, filepath: string): Promise<void> {
  const resp = await fetch("https://api.openai.com/v1/audio/speech", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${OPENAI_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "tts-1",
      input: text,
      voice: "alloy",
      response_format: "mp3",
      speed: 1.5,
    }),
  });

  if (!resp.ok) {
    const err = await resp.text();
    throw new Error(`TTS API error (${resp.status}): ${err}`);
  }

  const buffer = Buffer.from(await resp.arrayBuffer());
  await fs.writeFile(filepath, buffer);
}

// ──────────────────────────────────────────────
// Audio duration via ffprobe
// ──────────────────────────────────────────────

async function getAudioDuration(filepath: string): Promise<number> {
  const { stdout } = await execAsync(
    `ffprobe -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 "${filepath}"`,
  );
  return parseFloat(stdout.trim());
}

// ──────────────────────────────────────────────
// Clean up runtime assets
// ──────────────────────────────────────────────

async function cleanPublic(): Promise<void> {
  const publicDir = path.resolve("public");
  const files = await fs.readdir(publicDir);
  for (const file of files) {
    if (
      file.endsWith(".mp3") ||
      file.endsWith(".jpg") ||
      file.endsWith(".png") ||
      file.endsWith(".webp")
    ) {
      await fs.unlink(path.join(publicDir, file));
    }
  }
}

// ──────────────────────────────────────────────
// POST /render — async: returns jobId immediately
// ──────────────────────────────────────────────

interface SlideInput {
  title: string;
  bullets: string[];
  narration: string;
  urls?: string[];
}

interface RenderRequest {
  title: string;
  dateRange?: string;
  intro: string;
  slides: SlideInput[];
  outro: string;
}

app.post("/render", authMiddleware, async (req, res) => {
  const { title, dateRange, intro, slides, outro, callbackUrl } = req.body as RenderRequest & { callbackUrl?: string };

  if (!title || !intro || !slides?.length || !outro) {
    res.status(400).json({ error: "Missing required fields: title, intro, slides, outro" });
    return;
  }

  const jobId = randomUUID();
  jobs.set(jobId, { status: 'rendering', progress: 'starting', callbackUrl });

  // Fire-and-forget: start rendering asynchronously
  renderAsync(jobId, { title, dateRange, intro, slides, outro });

  // Respond immediately with jobId
  res.json({ jobId, status: 'rendering' });
});

// ──────────────────────────────────────────────
// Async render worker
// ──────────────────────────────────────────────

async function renderAsync(jobId: string, input: RenderRequest) {
  const startTime = Date.now();
  try {
    const { title, dateRange, intro, slides, outro } = input;
    const job = jobs.get(jobId)!;

    console.log(`[render] Job ${jobId} — Starting "${title}", ${slides.length} slides`);

    // 0. Clean old assets
    await cleanPublic();

    // 1. Fetch OG images for each slide
    job.progress = 'fetching OG images';
    console.log("[render] Fetching OG images...");
    const slidesWithImages = await Promise.all(
      slides.map(async (slide, i) => {
        for (const url of slide.urls || []) {
          const ogImage = await fetchOgImage(url);
          if (ogImage) {
            const ext = ogImage.match(/\.(jpe?g|png|webp)/i)?.[1] || "jpg";
            const filename = `slide-${i}.${ext}`;
            const saved = await downloadImage(
              ogImage,
              path.resolve("public", filename),
            );
            if (saved) {
              console.log(`[render]   slide-${i}: OG image saved (${filename})`);
              return { ...slide, imageUrl: filename };
            }
          }
        }
        console.log(`[render]   slide-${i}: No OG image, using gradient`);
        return { ...slide, imageUrl: null as string | null };
      }),
    );

    // 2. Generate TTS for each segment
    job.progress = 'generating TTS';
    console.log("[render] Generating TTS audio...");

    const introPath = path.resolve("public", "intro.mp3");
    await generateTTS(koreanizeTTS(intro), introPath);
    const introDur = await getAudioDuration(introPath);
    console.log(`[render]   intro: ${introDur.toFixed(1)}s`);

    const slideAudios = await Promise.all(
      slidesWithImages.map(async (slide, i) => {
        const audioPath = path.resolve("public", `slide-${i}.mp3`);
        await generateTTS(koreanizeTTS(slide.narration), audioPath);
        const dur = await getAudioDuration(audioPath);
        const durationSec = Math.max(MIN_SLIDE_SEC, dur + PADDING_SEC);
        console.log(
          `[render]   slide-${i}: TTS ${dur.toFixed(1)}s → frame duration ${durationSec.toFixed(1)}s`,
        );
        return {
          title: slide.title,
          bullets: slide.bullets,
          imageUrl: slide.imageUrl,
          audioFile: `slide-${i}.mp3`,
          durationInFrames: Math.ceil(durationSec * FPS),
        };
      }),
    );

    const outroPath = path.resolve("public", "outro.mp3");
    await generateTTS(koreanizeTTS(outro), outroPath);
    const outroDur = await getAudioDuration(outroPath);
    console.log(`[render]   outro: ${outroDur.toFixed(1)}s`);

    // 3. Build Remotion props
    const props = {
      title,
      dateRange: dateRange || "",
      introAudio: "intro.mp3",
      introDurationFrames: Math.ceil(Math.max(3, introDur + PADDING_SEC) * FPS),
      slides: slideAudios,
      outroAudio: "outro.mp3",
      outroDurationFrames: Math.ceil(
        Math.max(2, outroDur + PADDING_SEC) * FPS,
      ),
    };

    const expectedTotal =
      introDur +
      slideAudios.reduce(
        (sum, s) => sum + s.durationInFrames / FPS,
        0,
      ) +
      outroDur;
    console.log(`[render] Expected total: ~${expectedTotal.toFixed(1)}s`);

    // 4. Write props to temp file (avoid shell escaping issues)
    const propsPath = path.resolve("tmp-props.json");
    await fs.writeFile(propsPath, JSON.stringify(props));

    // 5. Render with Remotion
    job.progress = 'rendering video';
    console.log("[render] Starting Remotion render...");
    const dateStr = new Date().toISOString().slice(0, 10);
    const outPath = path.resolve("out", `ai-hoeway-${dateStr}.mp4`);

    const { stdout, stderr } = await execAsync(
      `npx remotion render src/index.ts NewsDigest "${outPath}" --props="${propsPath}"`,
      { cwd: path.resolve("."), timeout: 600_000, maxBuffer: 500 * 1024 * 1024 },
    );

    if (stderr) {
      console.log("[render] Remotion stderr:", stderr.slice(0, 500));
    }

    // 6. Verify output
    const videoDur = await getAudioDuration(outPath);
    console.log(
      `[render] Done! Expected: ~${expectedTotal.toFixed(1)}s, Actual: ${videoDur.toFixed(1)}s`,
    );

    // Clean up temp props file
    await fs.unlink(propsPath).catch(() => {});

    const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
    console.log(`[render] Job ${jobId} — Total time: ${elapsed}s`);

    const stats = await fs.stat(outPath);
    const fileName = `ai-hoeway-${dateStr}.mp4`;

    job.status = 'done';
    job.result = {
      videoUrl: `${BASE_URL}/out/${fileName}`,
      fileName,
      fileSizeBytes: stats.size,
      durationSeconds: videoDur,
      renderTimeSeconds: parseFloat(elapsed),
    };

    // Fire callback if provided
    if (job.callbackUrl) {
      fireCallback(job.callbackUrl, { status: 'done', ...job.result });
    }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`[render] Job ${jobId} — Error:`, message);
    const job = jobs.get(jobId);
    if (job) {
      job.status = 'error';
      job.error = message;
      if (job.callbackUrl) {
        fireCallback(job.callbackUrl, { status: 'error', error: message });
      }
    }
  }
}

async function fireCallback(url: string, body: Record<string, unknown>) {
  try {
    // n8n webhook-waiting: use GET with query params (POST gets 504 behind proxy)
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(body)) {
      qs.set(k, typeof v === 'object' ? JSON.stringify(v) : String(v));
    }
    const fullUrl = `${url}?${qs.toString()}`;
    console.log(`[callback] GET ${fullUrl}`);
    const resp = await fetch(fullUrl, { method: 'GET' });
    console.log(`[callback] Response: ${resp.status}`);
  } catch (err) {
    console.error(`[callback] Failed:`, err instanceof Error ? err.message : err);
  }
}

// ──────────────────────────────────────────────
// GET /render/status/:jobId — poll for result
// ──────────────────────────────────────────────

app.get("/render/status/:jobId", authMiddleware, (req, res) => {
  const job = jobs.get(req.params.jobId);
  if (!job) {
    res.status(404).json({ error: "Job not found" });
    return;
  }

  if (job.status === 'done') {
    res.json({ status: 'done', ...job.result });
    jobs.delete(req.params.jobId);
  } else if (job.status === 'error') {
    res.json({ status: 'error', error: job.error });
    jobs.delete(req.params.jobId);
  } else {
    res.json({ status: 'rendering', progress: job.progress });
  }
});

// ──────────────────────────────────────────────
// GET /health
// ──────────────────────────────────────────────

app.get("/health", (_req, res) => {
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

// ──────────────────────────────────────────────
// Start server
// ──────────────────────────────────────────────

const server = app.listen(PORT, () => {
  console.log(`Video render server listening on http://localhost:${PORT}`);
  console.log(`  POST /render              — start async render (returns jobId)`);
  console.log(`  GET  /render/status/:id   — poll render status`);
  console.log(`  GET  /health              — health check`);
  console.log(`  GET  /out/*               — serve rendered videos`);
});

// 10 minute timeout for long renders
server.timeout = 600_000;
