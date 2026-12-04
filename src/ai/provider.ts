import { z } from "zod";
import type { Bindings } from "../env";
import { consumeQuota } from "../db/repo";
import { HttpError } from "../lib/http";

export type ChatMessage = { role: "system" | "user" | "assistant"; content: string };

export type GenerateRequest = {
  messages: ChatMessage[];
  maxTokens?: number;
  temperature?: number;
  /** Logical caller used for per-user quotas. */
  userId: string;
};

export type GenerateResult = { text: string; model: string; latencyMs: number };

/** Provider-agnostic interface so ADABAYA is not coupled to one model or vendor. */
export interface ModelProvider {
  readonly name: string;
  generate(req: GenerateRequest): Promise<GenerateResult>;
}

export class AIUnavailableError extends HttpError {
  constructor(code: string, message: string) {
    super(503, code, message);
  }
}

const MessageSchema = z.object({
  role: z.enum(["system", "user", "assistant"]),
  content: z.string().min(1).max(24_000),
});
const RequestSchema = z.object({
  messages: z.array(MessageSchema).min(1).max(30),
  maxTokens: z.number().int().min(16).max(2048).optional(),
  temperature: z.number().min(0).max(1.5).optional(),
  userId: z.string().min(1),
});

/** Extracts text from the known Workers AI response shapes (legacy `response` and OpenAI-compatible `choices`). */
export function extractText(raw: unknown): string | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.response === "string") return r.response;
  if (r.response && typeof r.response === "object") return JSON.stringify(r.response);
  const choices = r.choices as Array<{ message?: { content?: unknown } }> | undefined;
  const content = choices?.[0]?.message?.content;
  if (typeof content === "string") return content;
  return null;
}

/** Removes markdown code fences and returns the first JSON object found in the text. */
export function extractJsonObject(text: string): unknown {
  const unfenced = text.replace(/```(?:json)?/gi, "").trim();
  const start = unfenced.indexOf("{");
  const end = unfenced.lastIndexOf("}");
  if (start === -1 || end <= start) throw new Error("no_json_object");
  return JSON.parse(unfenced.slice(start, end + 1));
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new AIUnavailableError("ai_timeout", "Layanan AI tidak merespons tepat waktu.")), ms);
    p.then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      (e) => {
        clearTimeout(t);
        reject(e);
      },
    );
  });
}

function int(v: string | undefined, d: number): number {
  const n = Number.parseInt(v ?? "", 10);
  return Number.isFinite(n) && n >= 0 ? n : d;
}

/**
 * Cloudflare Workers AI via the native `AI` binding.
 * - Only Workers AI models are used. There is NO fallback to any external paid provider.
 * - Daily global and per-user caps are enforced in D1 before inference to protect the account budget.
 */
export class WorkersAIProvider implements ModelProvider {
  readonly name = "workers-ai";
  constructor(private env: Bindings) {}

  models(): string[] {
    return [this.env.AI_MODEL_PRIMARY, this.env.AI_MODEL_FALLBACK].filter((m): m is string => !!m && m.startsWith("@cf/"));
  }

  async generate(input: GenerateRequest): Promise<GenerateResult> {
    const req = RequestSchema.parse(input);
    const ai = this.env.AI;
    const models = this.models();
    if (!ai || models.length === 0) throw new AIUnavailableError("ai_not_configured", "Layanan AI belum dikonfigurasi.");

    const globalLimit = int(this.env.AI_DAILY_LIMIT_GLOBAL, 200);
    const userLimit = int(this.env.AI_DAILY_LIMIT_PER_USER, 20);
    if (!(await consumeQuota(this.env.DB, `ai:user:${req.userId}`, userLimit))) {
      throw new HttpError(429, "ai_user_quota", "Batas harian penggunaan asisten AI Anda telah tercapai. Coba lagi besok.");
    }
    if (!(await consumeQuota(this.env.DB, "ai:global", globalLimit))) {
      throw new AIUnavailableError("ai_global_quota", "Kuota AI harian ADABAYA telah habis. Coba lagi besok.");
    }

    const timeoutMs = int(this.env.AI_TIMEOUT_MS, 25_000);
    let lastError = "unknown";
    for (const model of models) {
      const started = Date.now();
      try {
        const raw = await withTimeout(
          ai.run(model as keyof AiModels, {
            messages: req.messages,
            max_tokens: req.maxTokens ?? 700,
            temperature: req.temperature ?? 0.3,
          } as never),
          timeoutMs,
        );
        const text = extractText(raw)?.trim();
        if (!text) {
          lastError = "empty_output";
          continue;
        }
        return { text: text.slice(0, 12_000), model, latencyMs: Date.now() - started };
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        lastError = msg.slice(0, 200);
        // Quota/billing errors from the account are not retried on another model.
        if (/4006|neurons|quota|limit exceeded|daily free allocation/i.test(msg)) {
          console.warn("workers_ai_quota", model);
          throw new AIUnavailableError("ai_account_quota", "Kuota Workers AI akun telah habis untuk hari ini.");
        }
        console.warn("workers_ai_error", model, err instanceof HttpError ? err.code : "run_failed");
      }
    }
    console.warn("workers_ai_all_failed", lastError);
    throw new AIUnavailableError("ai_failed", "Layanan AI sedang tidak tersedia. Silakan coba lagi nanti.");
  }
}
