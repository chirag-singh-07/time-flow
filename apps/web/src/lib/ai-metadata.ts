import fs from "node:fs";
import fsp from "node:fs/promises";
import { prisma } from "@timeflow/db";
import {
  buildCandidateMetadataPool,
  buildRuleBasedMetadataSuggestions,
  decryptSecret,
  formatHumanDurationLabel,
  type MetadataGenerationResult,
} from "@timeflow/shared";

const NVIDIA_RERANK_ENDPOINT =
  "https://ai.api.nvidia.com/v1/retrieval/nvidia/nemotron-3.5-rerank-1b/reranking";

async function resolveProviderKeys(userId: string): Promise<{
  nvidiaKey: string | null;
  openAiKey: string | null;
  geminiKey: string | null;
}> {
  const settings = await prisma.applicationSettings.findUnique({
    where: { userId },
    select: {
      encryptedNvidiaKey: true,
      encryptedOpenAiKey: true,
      encryptedGeminiKey: true,
    },
  });
  const encSecret = process.env.ENCRYPTION_KEY || "";

  let nvidiaKey = process.env.NVIDIA_API_KEY || null;
  let openAiKey = process.env.OPENAI_API_KEY || null;
  let geminiKey = process.env.GEMINI_API_KEY || null;

  if (!nvidiaKey && settings?.encryptedNvidiaKey && encSecret.length >= 16) {
    try {
      nvidiaKey = decryptSecret(settings.encryptedNvidiaKey, encSecret);
    } catch {
      nvidiaKey = null;
    }
  }
  if (!openAiKey && settings?.encryptedOpenAiKey && encSecret.length >= 16) {
    try {
      openAiKey = decryptSecret(settings.encryptedOpenAiKey, encSecret);
    } catch {
      openAiKey = null;
    }
  }
  if (!geminiKey && settings?.encryptedGeminiKey && encSecret.length >= 16) {
    try {
      geminiKey = decryptSecret(settings.encryptedGeminiKey, encSecret);
    } catch {
      geminiKey = null;
    }
  }

  return { nvidiaKey, openAiKey, geminiKey };
}

function buildPrompt(input: {
  durationSeconds: number;
  style: string;
  resolution: string;
  themeHint?: string;
}) {
  const { naturalPhrase } = formatHumanDurationLabel(input.durationSeconds);
  return `Generate natural, non-clickbait, SEO-friendly YouTube metadata for a ${naturalPhrase} countdown timer video (${input.resolution}, style: ${input.style}${
    input.themeHint ? `, theme: ${input.themeHint}` : ""
  }). Avoid keyword stuffing and misleading claims. Return valid JSON ONLY with keys:
{
  "titleSuggestions": [string, string, string],
  "title": string,
  "description": string,
  "tags": string[],
  "hashtags": string[],
  "categoryId": "27",
  "playlistSuggestion": string
}`;
}

export async function callNvidiaNemotronRerank(params: {
  apiKey: string;
  queryText: string;
  passages: Array<{ text: string; image?: string }>;
}): Promise<Array<{ index: number; logit: number }>> {
  const res = await fetch(NVIDIA_RERANK_ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${params.apiKey}`,
      Accept: "application/json",
    },
    body: JSON.stringify({
      model: "nvidia/nemotron-3.5-rerank-1b",
      query: { text: params.queryText },
      passages: params.passages,
      truncate: "END",
    }),
  });

  if (!res.ok) {
    const errBody = await res.text().catch(() => "");
    throw new Error(`NVIDIA Rerank API returned ${res.status}: ${errBody.slice(0, 250)}`);
  }

  const data = (await res.json()) as {
    rankings?: Array<{ index: number; logit: number }>;
  };
  if (!Array.isArray(data.rankings) || data.rankings.length === 0) {
    throw new Error("NVIDIA Rerank API returned empty rankings");
  }
  return [...data.rankings].sort((a, b) => b.logit - a.logit);
}

async function generateWithNvidiaRerank(input: {
  apiKey: string;
  durationSeconds: number;
  style: string;
  resolution: string;
  themeHint?: string;
  thumbnailAbsPath?: string | null;
}): Promise<MetadataGenerationResult> {
  const fallback = buildRuleBasedMetadataSuggestions(input);
  const { naturalPhrase } = formatHumanDurationLabel(input.durationSeconds);
  const pool = buildCandidateMetadataPool(input);

  let thumbnailDataUrl: string | undefined;
  if (input.thumbnailAbsPath && fs.existsSync(input.thumbnailAbsPath)) {
    try {
      const buf = await fsp.readFile(input.thumbnailAbsPath);
      if (buf.length < 2 * 1024 * 1024) {
        thumbnailDataUrl = `data:image/png;base64,${buf.toString("base64")}`;
      }
    } catch {
      thumbnailDataUrl = undefined;
    }
  }

  const queryText = `High-clarity natural YouTube search title and description for a ${naturalPhrase} ${
    input.themeHint ? `${input.themeHint} ` : ""
  }countdown timer video in ${input.resolution} (${input.style.toLowerCase()} style)`;

  const titleRankings = await callNvidiaNemotronRerank({
    apiKey: input.apiKey,
    queryText,
    passages: pool.candidateTitles.map((t) => ({
      text: t,
      ...(thumbnailDataUrl ? { image: thumbnailDataUrl } : {}),
    })),
  });

  const descRankings = await callNvidiaNemotronRerank({
    apiKey: input.apiKey,
    queryText,
    passages: pool.candidateDescriptions.map((d) => ({ text: d })),
  });

  const rankedTitles = titleRankings
    .map((r) => pool.candidateTitles[r.index])
    .filter((t): t is string => Boolean(t));

  const bestDescription =
    pool.candidateDescriptions[descRankings[0]?.index ?? 0] ?? fallback.description;

  return {
    ...fallback,
    titleSuggestions:
      rankedTitles.length > 0 ? rankedTitles.slice(0, 5) : fallback.titleSuggestions,
    title: rankedTitles[0] ?? fallback.title,
    description: bestDescription,
    aiGenerated: true,
    modelUsed: "nvidia/nemotron-3.5-rerank-1b",
  };
}

async function callOpenAi(
  apiKey: string,
  prompt: string
): Promise<Partial<MetadataGenerationResult>> {
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: "gpt-4o-mini",
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: "You are a YouTube production metadata assistant." },
        { role: "user", content: prompt },
      ],
      temperature: 0.6,
    }),
  });
  if (!res.ok) throw new Error(`OpenAI API returned ${res.status}`);
  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = data.choices?.[0]?.message?.content;
  if (!content) throw new Error("Empty OpenAI response");
  return JSON.parse(content) as Partial<MetadataGenerationResult>;
}

async function callGemini(
  apiKey: string,
  prompt: string
): Promise<Partial<MetadataGenerationResult>> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(
    apiKey
  )}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { responseMimeType: "application/json" },
    }),
  });
  if (!res.ok) throw new Error(`Gemini API returned ${res.status}`);
  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const content = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!content) throw new Error("Empty Gemini response");
  return JSON.parse(content) as Partial<MetadataGenerationResult>;
}

export async function generateVideoMetadata(input: {
  userId: string;
  durationSeconds: number;
  style: string;
  resolution: string;
  themeHint?: string;
  thumbnailAbsPath?: string | null;
  useAi: boolean;
  provider: "AUTO" | "NVIDIA" | "OPENAI" | "GEMINI" | "RULE_BASED";
}): Promise<MetadataGenerationResult> {
  const fallback = buildRuleBasedMetadataSuggestions(input);

  if (!input.useAi || input.provider === "RULE_BASED") {
    return fallback;
  }

  const { nvidiaKey, openAiKey, geminiKey } = await resolveProviderKeys(input.userId);
  const prompt = buildPrompt(input);

  try {
    if ((input.provider === "NVIDIA" || input.provider === "AUTO") && nvidiaKey) {
      return await generateWithNvidiaRerank({
        apiKey: nvidiaKey,
        durationSeconds: input.durationSeconds,
        style: input.style,
        resolution: input.resolution,
        themeHint: input.themeHint,
        thumbnailAbsPath: input.thumbnailAbsPath,
      });
    }

    let aiResult: Partial<MetadataGenerationResult> | null = null;
    let modelUsed = fallback.modelUsed;

    if ((input.provider === "OPENAI" || input.provider === "AUTO") && openAiKey) {
      aiResult = await callOpenAi(openAiKey, prompt);
      modelUsed = "openai/gpt-4o-mini";
    } else if ((input.provider === "GEMINI" || input.provider === "AUTO") && geminiKey) {
      aiResult = await callGemini(geminiKey, prompt);
      modelUsed = "gemini/gemini-2.0-flash";
    }

    if (!aiResult || !aiResult.title) {
      return fallback;
    }

    return {
      titleSuggestions:
        Array.isArray(aiResult.titleSuggestions) && aiResult.titleSuggestions.length > 0
          ? aiResult.titleSuggestions.slice(0, 5)
          : [aiResult.title, ...fallback.titleSuggestions.slice(0, 2)],
      title: aiResult.title.slice(0, 100),
      description: (aiResult.description || fallback.description).slice(0, 5000),
      tags:
        Array.isArray(aiResult.tags) && aiResult.tags.length > 0
          ? aiResult.tags.slice(0, 20)
          : fallback.tags,
      hashtags:
        Array.isArray(aiResult.hashtags) && aiResult.hashtags.length > 0
          ? aiResult.hashtags.slice(0, 10)
          : fallback.hashtags,
      categoryId: aiResult.categoryId || fallback.categoryId,
      playlistSuggestion: aiResult.playlistSuggestion || fallback.playlistSuggestion,
      aiGenerated: true,
      modelUsed,
    };
  } catch (err) {
    console.warn("[Metadata AI fallback]", err instanceof Error ? err.message : err);
    return fallback;
  }
}
