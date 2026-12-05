import { inflateSync } from 'node:zlib'

/**
 * Deterministic fallback extractor for PDFs (Slice 4 reliability path).
 *
 * Used ONLY when the primary AI provider is unreachable/unauthorized: pulls
 * the literal text runs out of simple PDF streams (uncompressed or Flate
 * compressed, e.g. the seed's generated BOLs) and maps well-known freight
 * labels onto structured fields. Results are always flagged low-confidence
 * (0.5) so they land in the human review queue — never auto-accepted.
 */

export interface FallbackExtraction {
  documentType: string
  confidence: number
  summary: string
  fields: Record<string, string>
}

function decodeStream(content: Buffer): string {
  // Collect every stream ... endstream payload; inflate the Flate ones.
  const parts: string[] = []
  const marker = /stream\r?\n/g
  let match: RegExpExecArray | null
  while ((match = marker.exec(content.toString('latin1'))) !== null) {
    const start = match.index + match[0].length
    const end = content.indexOf('endstream', start)
    if (end === -1) continue
    const chunk = content.subarray(start, end)
    let text = ''
    try {
      text = inflateSync(chunk).toString('latin1')
    } catch {
      text = chunk.toString('latin1')
    }
    parts.push(text)
    marker.lastIndex = end
  }
  if (parts.length === 0) {
    // Uncompressed content streams may live directly in the file body.
    parts.push(content.toString('latin1'))
  }
  return parts.join('\n')
}

function extractTextRuns(pdf: string): string {
  const runs: string[] = []
  const tj = /\((?:\\.|[^\\()])*\)\s*Tj/g
  let match: RegExpExecArray | null
  while ((match = tj.exec(pdf)) !== null) {
    const raw = match[0].replace(/\)\s*Tj$/, '').slice(1)
    runs.push(raw.replace(/\\([()\\])/g, '$1'))
  }
  // Also handle TJ arrays (text shown in pieces).
  const tjArrays = /\[((?:\\.|[^\\]])*)\]\s*TJ/g
  while ((match = tjArrays.exec(pdf)) !== null) {
    const strings = [...match[1].matchAll(/\((?:\\.|[^\\()])*\)/g)].map((s) =>
      s[0].slice(1, -1).replace(/\\([()\\])/g, '$1'),
    )
    if (strings.length) runs.push(strings.join(' '))
  }
  return runs.join(' ').replace(/\s+/g, ' ').trim()
}

// Freight label keywords that terminate a captured value.
const LABEL_TERMINATORS =
  /\s+(?:BILL OF LADING|SHIPPER|CONSIGNEE|PICKUP|DELIVERY|COMMODITY|PIECES|WEIGHT|TRAILER|SEAL|INVOICE|SIGNED|DATE|CARRIER|RATE|TOTAL|NOTES?|RECEIVED|CONDITION)\b/i

function capture(text: string, patterns: RegExp[]): string | null {
  for (const re of patterns) {
    const m = text.match(re)
    if (m && m[1]) {
      // Trim anything that bled into the next label keyword.
      const cut = m[1].replace(LABEL_TERMINATORS, '').trim()
      if (cut) return cut
    }
  }
  return null
}

function put(fields: Record<string, string>, key: string, value: string | null) {
  if (value && value.length > 0) fields[key] = value
}

export function extractPdfTextHeuristics(
  bytes: Uint8Array,
  docType: string,
): FallbackExtraction | null {
  const pdf = decodeStream(bytes)
  const text = extractTextRuns(pdf)
  if (!text || text.length < 12) return null

  const fields: Record<string, string> = {}
  const upper = text.toUpperCase()

  put(fields, 'referenceNumber', capture(text, [/BOL[-# ]*(\d{2,10})/i, /BOL NUMBER[:# ]*(\S+)/i, /REF(?:ERENCE)?[:# ]*(\S+)/i]))
  put(fields, 'shipper', capture(text, [/SHIPPER[: ]*([A-Za-z0-9 .,&'-]{3,60})/i]))
  put(fields, 'consignee', capture(text, [/CONSIGNEE[: ]*([A-Za-z0-9 .,&'-]{3,60})/i]))
  put(fields, 'pickupLocation', capture(text, [/PICKUP[: ]*([A-Za-z0-9 ,'-]{3,50})/i]))
  put(fields, 'deliveryLocation', capture(text, [/DELIVERY[: ]*([A-Za-z0-9 ,'-]{3,50})/i]))
  put(fields, 'commodity', capture(text, [/COMMODITY[: ]*([A-Za-z0-9 .,-]{3,50})/i]))
  put(fields, 'pieces', capture(text, [/PIECES[: ]*(\d{1,6})/i, /(\d{1,6})\s+PCS/i]))
  put(fields, 'weightLbs', capture(text, [/WEIGHT[: ]*([\d,]{2,10})/i]))
  put(fields, 'trailerNumber', capture(text, [/TRAILER[: ]*([A-Za-z0-9-]{2,20})/i]))
  put(fields, 'sealNumber', capture(text, [/SEAL[: ]*([A-Za-z0-9-]{2,20})/i]))
  put(fields, 'pickupDate', capture(text, [/\b(\d{4}-\d{2}-\d{2})\b/]))
  put(fields, 'invoiceNumber', capture(text, [/INVOICE[-# ]*(\d{2,10})/i]))
  put(fields, 'totalAmount', capture(text, [/\$\s?([\d,]+\.\d{2})/]))
  put(fields, 'signedBy', capture(text, [/SIGNED(?: BY)?[: ]*([A-Za-z .'-]{3,40})/i]))
  put(fields, 'rateAmount', capture(text, [/\$\s?([\d,]+\.\d{2})/]))

  const isBolish = upper.includes('BILL OF LADING') || Boolean(fields.referenceNumber)
  const isInvoice = upper.includes('INVOICE') || Boolean(fields.invoiceNumber)
  const isPod = upper.includes('PROOF OF DELIVERY') || upper.includes('POD') || Boolean(fields.signedBy)

  const summary =
    `Fallback text extraction (AI provider unavailable). Read ${text.length} characters of embedded text ` +
    `and mapped ${Object.keys(fields).length} field(s). Values need human verification.`

  return {
    documentType: isInvoice ? 'INVOICE' : isPod ? 'POD' : isBolish ? 'BOL' : docType || 'OTHER',
    confidence: 0.5,
    summary,
    fields,
  }
}
