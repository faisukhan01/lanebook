import ZAI, { type ZAIConfig } from 'z-ai-web-dev-sdk'
import { z } from 'zod'

/**
 * AI document extraction adapter (Slice 4).
 *
 * Backend-only. Uses z-ai-web-dev-sdk (Z.AI) vision-capable chat to extract
 * structured freight data from uploaded shipment documents (BOL / invoice /
 * POD / rate confirmation). The provider stays swappable: everything above
 * the engine talks to `extractDocument()` and a validated `ExtractedDoc`.
 *
 * Client config resolution (provider stays swappable, env-only provisioning):
 * 1. AI_API_KEY alone → Google Gemini free tier (100% free vision extraction).
 *    Defaults to Gemini's OpenAI-compatible endpoint
 *    (https://generativelanguage.googleapis.com/v1beta/openai) and the
 *    vision-capable gemini-3.8-flash model. AI_BASE_URL / AI_MODEL override
 *    for any other OpenAI-compatible vendor. This path takes precedence over
 *    ZAI_* so a free provider can replace a paid one without deleting env
 *    vars — the Z.AI key stays configured as an inert fallback.
 * 2. ZAI_API_KEY alone → direct OpenAI-compatible call against the Z.AI open
 *    platform (default base https://api.z.ai/api/paas/v4, default vision model
 *    glm-4.5v). Optional ZAI_BASE_URL/ZAI_MODEL overrides.
 * 3. ZAI_API_KEY + ZAI_TOKEN + ZAI_BASE_URL → SDK client with explicit config
 *    (internal-gateway style: Bearer apiKey + X-Token header).
 * 4. No explicit key → SDK config-file chain (sandbox .z-ai-config).
 */

type ZaiClient = InstanceType<typeof ZAI>
type ZaiCtor = new (config: ZAIConfig) => ZaiClient

const OPEN_PLATFORM_BASE_URL = 'https://api.z.ai/api/paas/v4'
const OPEN_PLATFORM_VISION_MODEL = 'glm-4.5v'

interface DirectProviderConfig {
  baseUrl: string
  apiKey: string
  model: string
  /** 'zai' adds the Z.AI-only thinking toggle; generic providers reject unknown params. */
  provider: 'zai' | 'generic'
}

function getZaiDirectProvider(): DirectProviderConfig | null {
  const apiKey = process.env.ZAI_API_KEY?.trim()
  if (!apiKey) return null
  return {
    baseUrl: (process.env.ZAI_BASE_URL?.trim() || OPEN_PLATFORM_BASE_URL).replace(/\/+$/, ''),
    apiKey,
    model: process.env.ZAI_MODEL?.trim() || OPEN_PLATFORM_VISION_MODEL,
    provider: 'zai',
  }
}

const GEMINI_OPENAI_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta/openai'
/** Free-tier vision model. gemini-2.5-flash is retired for new accounts; 3.8-flash is the current flagship flash. */
const GEMINI_DEFAULT_MODEL = 'gemini-3.8-flash'

function getGenericProvider(): DirectProviderConfig | null {
  const apiKey = process.env.AI_API_KEY?.trim()
  if (!apiKey) return null
  // AI_API_KEY alone → assume Google Gemini free tier (vision-capable, $0).
  const baseUrl =
    process.env.AI_BASE_URL?.trim() || GEMINI_OPENAI_BASE_URL
  const model =
    process.env.AI_MODEL?.trim() ||
    (baseUrl.includes('generativelanguage.googleapis.com') ? GEMINI_DEFAULT_MODEL : '')
  if (!model) {
    throw new Error('AI_MODEL is required when AI_BASE_URL is not a known provider (e.g. AI_MODEL=gemini-3.8-flash)')
  }
  return { baseUrl: baseUrl.replace(/\/+$/, ''), apiKey, model, provider: 'generic' }
}

async function directVisionCompletion(cfg: DirectProviderConfig, messages: VisionMessage[]): Promise<string> {
  let res: Response
  const body: Record<string, unknown> = {
    model: cfg.model,
    messages,
    max_tokens: 2048,
  }
  if (cfg.provider === 'zai') body.thinking = { type: 'disabled' }
  try {
    res = await fetch(`${cfg.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${cfg.apiKey}`,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(120_000),
    })
  } catch (cause) {
    throw new Error(
      `AI provider unreachable (${cfg.baseUrl}): ${cause instanceof Error ? cause.message : String(cause)}`,
    )
  }

  const bodyText = await res.text()
  let payload: {
    choices?: Array<{ message?: { content?: string } }>
    error?: { code?: string | number; message?: string }
  }
  try {
    payload = JSON.parse(bodyText) as typeof payload
  } catch {
    throw new Error(`AI provider returned non-JSON response (HTTP ${res.status})`)
  }

  if (!res.ok) {
    const code = payload.error?.code ?? res.status
    const message = payload.error?.message ?? 'request failed'
    throw new Error(`AI provider error ${code}: ${message}`)
  }

  const content = payload.choices?.[0]?.message?.content
  if (!content || !content.trim()) throw new Error('Model returned an empty response')
  return content
}

type ResolvedProvider = { kind: 'direct'; config: DirectProviderConfig } | { kind: 'sdk'; client: ZaiClient }

async function resolveProvider(): Promise<ResolvedProvider> {
  // Generic OpenAI-compatible provider wins (free-tier path for any vendor).
  const generic = getGenericProvider()
  if (generic) return { kind: 'direct', config: generic }

  const apiKey = process.env.ZAI_API_KEY?.trim()
  const token = process.env.ZAI_TOKEN?.trim()
  const baseUrl = process.env.ZAI_BASE_URL?.trim()

  // Internal-gateway style credentials (key + token + base) go through the SDK.
  if (apiKey && token && baseUrl) {
    return { kind: 'sdk', client: new (ZAI as unknown as ZaiCtor)({ baseUrl, apiKey, token }) }
  }
  // Open-platform key alone → direct OpenAI-compatible completion.
  if (apiKey) {
    const direct = getZaiDirectProvider()
    if (direct) return { kind: 'direct', config: direct }
  }
  // Sandbox / config-file chain.
  return { kind: 'sdk', client: await ZAI.create() }
}

export const extractedFieldsSchema = z
  .object({
    documentType: z.enum(['BOL', 'INVOICE', 'POD', 'RATE_CONFIRMATION', 'OTHER']),
    confidence: z.number().min(0).max(1),
    summary: z.string().min(1).max(600),
    fields: z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()])),
  })
  .passthrough()

export type ExtractedDoc = z.infer<typeof extractedFieldsSchema>

/** Documents at or above this confidence are auto-accepted; below go to the human review queue. */
export const AUTO_ACCEPT_CONFIDENCE = 0.75

const FIELD_PROMPTS: Record<string, string> = {
  BOL: `bolNumber, shipper, consignee, pickupLocation, deliveryLocation, commodity, pieces, weightLbs, trailerNumber, sealNumber, pickupDate`,
  INVOICE: `invoiceNumber, invoiceDate, totalAmount, currency, carrierName, customerName, paymentTerms`,
  POD: `signedBy, deliveryDate, receivedPieces, conditionNotes, exceptions, signaturePresent (boolean)`,
  RATE_CONFIRMATION: `rcNumber, rateAmount, currency, carrierName, origin, destination, pickupDate`,
  OTHER: `title, referenceNumber, date`,
}

function buildPrompt(docType: string): string {
  const fields = FIELD_PROMPTS[docType] ?? FIELD_PROMPTS.OTHER
  return [
    `You are a freight-operations document parser. Extract structured data from the attached shipment document.`,
    `The document was uploaded as type ${docType} (Bill of Lading / invoice / proof of delivery / rate confirmation).`,
    ``,
    `Return STRICT JSON only — no markdown fences, no commentary — with exactly this shape:`,
    `{`,
    `  "documentType": "BOL" | "INVOICE" | "POD" | "RATE_CONFIRMATION" | "OTHER",`,
    `  "confidence": number between 0 and 1 (how sure you are that every field is correctly read),`,
    `  "summary": one or two sentences describing the document,`,
    `  "fields": { ... } — include these keys when present in the document: ${fields}.`,
    `    Use null for fields that are not on the document. Dates as YYYY-MM-DD. Amounts as numbers.`,
    `}`,
    ``,
    `Rules: never invent values; if the document is unreadable or is not a freight document, set confidence to 0 and put an explanation in summary.`,
  ].join('\n')
}

function parseModelJson(text: string): unknown {
  const trimmed = text
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```\s*$/, '')
    .trim()
  const start = trimmed.indexOf('{')
  const end = trimmed.lastIndexOf('}')
  if (start === -1 || end === -1 || end <= start) throw new Error('Model returned no JSON object')
  return JSON.parse(trimmed.slice(start, end + 1))
}

type VisionContentPart =
  | { type: 'text'; text: string }
  | { type: 'image_url'; image_url: { url: string } }
  | { type: 'file_url'; file_url: { url: string } }

interface VisionMessage {
  role: 'user'
  content: VisionContentPart[]
}

function mediaPart(
  mimeType: string,
  base64: string,
): { type: 'image_url'; image_url: { url: string } } | { type: 'file_url'; file_url: { url: string } } {
  if (mimeType.startsWith('image/')) {
    return { type: 'image_url', image_url: { url: `data:${mimeType};base64,${base64}` } }
  }
  return { type: 'file_url', file_url: { url: `data:${mimeType};base64,${base64}` } }
}

export interface ExtractParams {
  fileName: string
  mimeType: string
  base64: string
  docType: string
}

/**
 * Extract structured freight data from a stored document with the Z.AI vision
 * model. Throws on transport/model failure — callers decide retry vs failure.
 */
export async function extractDocument(params: ExtractParams): Promise<ExtractedDoc> {
  const { fileName, mimeType, base64, docType } = params

  const messages: VisionMessage[] = [
    {
      role: 'user',
      content: [
        { type: 'text', text: buildPrompt(docType) },
        { type: 'text', text: `File name: ${fileName}` },
        mediaPart(mimeType, base64),
      ],
    },
  ]

  const provider = await resolveProvider()
  let raw: string
  if (provider.kind === 'direct') {
    raw = await directVisionCompletion(provider.config, messages)
  } else {
    const completion = await provider.client.chat.completions.createVision({
      messages: messages as never,
      thinking: { type: 'disabled' },
    })
    raw = completion.choices[0]?.message?.content ?? ''
    if (!raw.trim()) throw new Error('Model returned an empty response')
  }

  return extractedFieldsSchema.parse(parseModelJson(raw))
}
