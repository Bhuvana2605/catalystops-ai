import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import { getGeminiModelName, isGeminiConfigured } from "@/lib/env";

export type GeminiResult<T> =
  | { ok: true; data: T; model: string }
  | { ok: false; status: number; errorCode: string; message: string };

function getClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY!;
  return new GoogleGenAI({ apiKey });
}

function mapGeminiError(err: unknown): {
  status: number;
  errorCode: string;
  message: string;
} {
  const msg = err instanceof Error ? err.message : String(err);
  const lower = msg.toLowerCase();

  if (lower.includes("429") || lower.includes("quota") || lower.includes("rate")) {
    return {
      status: 429,
      errorCode: "AI_RATE_LIMIT",
      message: "Gemini API rate limit or quota reached. Please wait briefly and try again.",
    };
  }
  if (lower.includes("401") || lower.includes("403") || lower.includes("api key")) {
    return {
      status: 503,
      errorCode: "AI_AUTH_ERROR",
      message: "Gemini API authentication failed. Please check GEMINI_API_KEY configuration on the server.",
    };
  }
  if (lower.includes("fetch") || lower.includes("network") || lower.includes("econn")) {
    return {
      status: 503,
      errorCode: "AI_NETWORK_ERROR",
      message: "Unable to reach the Gemini API service due to a network error.",
    };
  }

  return {
    status: 502,
    errorCode: "AI_PROVIDER_ERROR",
    message: "The AI service returned an unexpected error. Please try again.",
  };
}

function stripJsonFences(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith("```")) {
    return trimmed
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/, "")
      .trim();
  }
  return trimmed;
}

export async function generateTextWithGemini(params: {
  systemInstruction: string;
  prompt: string;
  temperature?: number;
}): Promise<GeminiResult<string>> {
  if (!isGeminiConfigured()) {
    return {
      ok: false,
      status: 503,
      errorCode: "AI_NOT_CONFIGURED",
      message:
        "Live AI is currently unavailable because GEMINI_API_KEY is not configured on the server.",
    };
  }

  const model = getGeminiModelName();
  try {
    const ai = getClient();
    const response = await ai.models.generateContent({
      model,
      contents: params.prompt,
      config: {
        systemInstruction: params.systemInstruction,
        temperature: params.temperature ?? 0.3,
      },
    });

    const text = response.text?.trim();
    if (!text) {
      return {
        ok: false,
        status: 502,
        errorCode: "EMPTY_AI_RESPONSE",
        message: "Gemini returned an empty response. Please try refining your prompt.",
      };
    }

    return { ok: true, data: text, model };
  } catch (err) {
    const mapped = mapGeminiError(err);
    return { ok: false, ...mapped };
  }
}

export async function generateStructuredWithGemini<T>(params: {
  systemInstruction: string;
  prompt: string;
  schema: z.ZodType<T>;
  temperature?: number;
}): Promise<GeminiResult<T>> {
  if (!isGeminiConfigured()) {
    return {
      ok: false,
      status: 503,
      errorCode: "AI_NOT_CONFIGURED",
      message:
        "Live AI is currently unavailable because GEMINI_API_KEY is not configured on the server.",
    };
  }

  const model = getGeminiModelName();
  try {
    const ai = getClient();
    const response = await ai.models.generateContent({
      model,
      contents: params.prompt,
      config: {
        systemInstruction: params.systemInstruction,
        responseMimeType: "application/json",
        temperature: params.temperature ?? 0.2,
      },
    });

    const rawText = response.text;
    if (!rawText) {
      return {
        ok: false,
        status: 502,
        errorCode: "EMPTY_AI_RESPONSE",
        message: "Gemini returned an empty response for structured output.",
      };
    }

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(stripJsonFences(rawText));
    } catch {
      return {
        ok: false,
        status: 502,
        errorCode: "INVALID_AI_JSON",
        message: "The AI response could not be parsed as valid JSON. Please retry.",
      };
    }

    const validated = params.schema.safeParse(parsedJson);
    if (!validated.success) {
      return {
        ok: false,
        status: 502,
        errorCode: "SCHEMA_VALIDATION_FAILED",
        message: "The AI response did not match the expected operational schema. Please retry.",
      };
    }

    return { ok: true, data: validated.data, model };
  } catch (err) {
    const mapped = mapGeminiError(err);
    return { ok: false, ...mapped };
  }
}
