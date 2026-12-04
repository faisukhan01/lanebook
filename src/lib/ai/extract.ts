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
 * Client config resolution: explicit env credentials win
 * (ZAI_BASE_URL / ZAI_API_KEY / ZAI_TOKEN) so the provider can be pointed at
 * real keys without touching the sandbox config file; otherwise the SDK's own
 * config-file chain is used as-is.
 */

type ZaiClient = InstanceType<typeof ZAI>
type ZaiCtor = new (config: ZAIConfig) => ZaiClient

let cachedClient: ZaiClient | null = null

function getClient(): ZaiClient {
  if (cachedClient) return cachedClient
  const baseUrl = process.env.ZAI_BASE_URL
  const apiKey = process.env.ZAI_API_KEY
  const token = process.env.ZAI_TOKEN
  if (baseUrl && apiKey) {
    cachedClient = new (ZAI as unknown as ZaiCtor)({ baseUrl, apiKey, ...(token ? { token } : {}) })
  } else {
    cachedClient = null
  }
  return cachedClient
}

async function createClient(): Promise<ZaiClient> {
  const explicit = getClient()
  if (explicit) return explicit
  return ZAI.create()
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
  const zai = await createClient()

  const completion = await zai.chat.completions.createVision({
    messages: [
      {
        role: 'user',
        content: [
          { type: 'text', text: buildPrompt(docType) },
          { type: 'text', text: `File name: ${fileName}` },
          mediaPart(mimeType, base64),
        ],
      },
    ],
    thinking: { type: 'disabled' },
  })

  const raw = completion.choices[0]?.message?.content
  if (!raw || !raw.trim()) throw new Error('Model returned an empty response')

  return extractedFieldsSchema.parse(parseModelJson(raw))
}
