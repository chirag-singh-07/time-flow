import { prisma } from "@timeflow/db";
import {
  buildRuleBasedMetadataSuggestions,
  decryptSecret,
  formatHumanDurationLabel,
  type MetadataGenerationResult,
} from "@timeflow/shared";

async function resolveProviderKeys(userId: string): Promise<{
  openAiKey: string | null;
  geminiKey: string | null;
}> {
  const settings = await prisma.applicationSettings.findUnique({
    where: { userId },
    select: { encryptedOpenAiKey: true, encryptedGeminiKey: true },
  });
  const encSecret = process.env.ENCRYPTION_KEY || "";

  let openAiKey = process.env.OPENAI_API_KEY || null;
  let geminiKey = process.env.GEMINI_API_KEY || null;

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

  return { openAiKey, geminiKey };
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
  useAi: boolean;
  provider: "AUTO" | "OPENAI" | "GEMINI" | "RULE_BASED";
}): Promise<MetadataGenerationResult> {
  const fallback = buildRuleBasedMetadataSuggestions(input);

  if (!input.useAi || input.provider === "RULE_BASED") {
    return fallback;
  }

  const { openAiKey, geminiKey } = await resolveProviderKeys(input.userId);
  const prompt = buildPrompt(input);

  try {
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
