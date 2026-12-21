// =============================================================================
// CYBERSLEUTH AI - Dependency-free PDF writer (forensic report layout)
// =============================================================================
// Produces a real, valid PDF from structured sections with a report-style
// layout: cover block, dark-red section headings with rules, and a running
// header/footer with page numbers on every page.
//
// Used as the client-side path for "Download PDF" when the server has no
// rendered file for a report (demo snapshot reports). The content is always
// built from the actual report/investigation data that is loaded - sections
// without data stay explicitly "Not Available"/"Not Analysed", never invented.
// =============================================================================

export interface PdfSection {
  heading: string
  lines: string[]
}

const PAGE_W = 595 // A4 width in points
const PAGE_H = 842 // A4 height in points
const MARGIN_X = 56
const MARGIN_TOP = 86 // space reserved for the running header
const MARGIN_BOTTOM = 66 // space reserved for the running footer
const BODY_SIZE = 9.5
const LINE_H = 13.2
const HEADING_SIZE = 11.5
const TITLE_SIZE = 19

// SYNORA palette (RGB 0-1): deep crimson for headings/brand.
const CRIMSON: [number, number, number] = [0.62, 0.08, 0.13]
const INK: [number, number, number] = [0.1, 0.1, 0.12]
const MUTED: [number, number, number] = [0.42, 0.42, 0.45]

/** Make a string safe for a WinAnsi PDF string literal (ASCII + common chars). */
function sanitize(input: string): string {
  return String(input ?? '')
    .replace(/\u2014|\u2013/g, '-') // em/en dash
    .replace(/\u2018|\u2019/g, "'")
    .replace(/\u201C|\u201D/g, '"')
    .replace(/\u2022/g, '-')
    .replace(/\u00A0/g, ' ')
    .replace(/[^\x20-\x7E]/g, '?')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)')
}

function wrap(text: string, cols: number): string[] {
  const words = sanitize(text).split(/\s+/).filter(Boolean)
  if (words.length === 0) return ['']
  const lines: string[] = []
  let current = ''
  for (const word of words) {
    if (current && current.length + 1 + word.length > cols) {
      lines.push(current)
      current = word
    } else {
      current = current ? `${current} ${word}` : word
    }
  }
  if (current) lines.push(current)
  return lines
}

type Op =
  | { type: 'text'; text: string; size: number; bold?: boolean; gap: number; gapBefore?: number; color?: [number, number, number]; ruleAfter?: boolean }
  | { type: 'space'; gap: number }

function layout(title: string, subtitle: string, sections: PdfSection[]): Op[][] {
  const pages: Op[][] = [[]]
  const usable = PAGE_H - MARGIN_TOP - MARGIN_BOTTOM
  const push = (op: Op) => {
    const page = pages[pages.length - 1]
    const used = page.reduce((sum, o) => sum + (o.type === 'space' ? o.gap : (o.gapBefore ?? 0) + o.gap), 0)
    const need = op.type === 'space' ? op.gap : (op.gapBefore ?? 0) + op.gap
    if (used + need > usable && page.length > 0) pages.push([op])
    else page.push(op)
  }

  // Cover block
  for (const line of wrap(title, 56)) push({ type: 'text', text: line, size: TITLE_SIZE, bold: true, gap: 26, color: CRIMSON })
  for (const line of wrap(subtitle, 92)) push({ type: 'text', text: line, size: BODY_SIZE, gap: 14, color: MUTED })
  push({ type: 'text', text: 'Forensic examination report - generated from the recorded case data', size: 8.5, gap: 12, color: MUTED, ruleAfter: true })

  for (const section of sections) {
    push({ type: 'space', gap: 10 })
    for (const line of wrap(section.heading.toUpperCase(), 78)) {
      push({ type: 'text', text: line, size: HEADING_SIZE, bold: true, gap: 15, color: CRIMSON, ruleAfter: true })
    }
    for (const raw of section.lines) {
      if (raw === '') {
        push({ type: 'space', gap: 5 })
        continue
      }
      for (const line of wrap(raw, 96)) push({ type: 'text', text: line, size: BODY_SIZE, gap: LINE_H, color: INK })
    }
  }
  return pages
}

function escapeText(text: string): string {
  return sanitize(text)
}

function colorOp(color?: [number, number, number]): string {
  if (!color) return ''
  return `${color[0]} ${color[1]} ${color[2]} rg `
}

function textOp(op: Extract<Op, { type: 'text' }>, x: number, y: number): string {
  const font = op.bold ? '/F2' : '/F1'
  return `BT ${colorOp(op.color)}${font} ${op.size} Tf 1 0 0 1 ${x} ${y.toFixed(1)} Tm (${escapeText(op.text)}) Tj ET\n`
}

function ruleOp(y: number, color: [number, number, number], width = 0.6): string {
  return `q ${width} w ${color[0]} ${color[1]} ${color[2]} RG ${MARGIN_X} ${y.toFixed(1)} m ${PAGE_W - MARGIN_X} ${y.toFixed(1)} l S Q\n`
}

/**
 * Build a PDF file as a Blob from a title and structured sections.
 * All offsets are computed on the sanitized ASCII-only byte stream.
 */
export function buildPdf(title: string, subtitle: string, sections: PdfSection[]): Blob {
  const pages = layout(title, subtitle, sections)

  const objects: string[] = []
  const pageObjIds: number[] = []
  const contentObjIds: number[] = []

  // Object ids: 1 catalog, 2 pages, 3 body font, 4 bold font,
  // then per page: page object + content stream object.
  let nextId = 5
  for (let i = 0; i < pages.length; i += 1) {
    pageObjIds.push(nextId++)
    contentObjIds.push(nextId++)
  }

  objects.push(`<< /Type /Catalog /Pages 2 0 R >>`)
  objects.push(
    `<< /Type /Pages /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pages.length} >>`,
  )
  objects.push(`<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>`)
  objects.push(`<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>`)

  pages.forEach((ops, index) => {
    let stream = ''

    // Running header
    stream += `BT ${colorOp(CRIMSON)}/F2 8.5 Tf 1 0 0 1 ${MARGIN_X} ${PAGE_H - 44} Tm (SYNORA AI - THE CYBER SIGIL) Tj ET\n`
    stream += `BT ${colorOp(MUTED)}/F1 7.5 Tf 1 0 0 1 ${PAGE_W - MARGIN_X - 150} ${PAGE_H - 44} Tm (FORENSIC REPORT - CONFIDENTIAL) Tj ET\n`
    stream += ruleOp(PAGE_H - 52, CRIMSON, 0.8)

    let y = PAGE_H - MARGIN_TOP
    for (const op of ops) {
      if (op.type === 'space') {
        y -= op.gap
        continue
      }
      y -= op.gapBefore ?? 0
      y -= op.gap
      stream += textOp(op, MARGIN_X, y)
      if (op.ruleAfter) stream += ruleOp(y - 4, CRIMSON, 0.5)
    }

    // Running footer
    stream += ruleOp(46, MUTED, 0.5)
    stream += `BT ${colorOp(MUTED)}/F1 7 Tf 1 0 0 1 ${MARGIN_X} 34 Tm (Generated from actual case data - unavailable sections are marked Not Available / Not Analysed.) Tj ET\n`
    const pageLabel = `Page ${index + 1} / ${pages.length}`
    stream += `BT ${colorOp(MUTED)}/F2 7.5 Tf 1 0 0 1 ${PAGE_W - MARGIN_X - pageLabel.length * 4.2} 34 Tm (${pageLabel}) Tj ET\n`

    const content = stream
    const pageId = pageObjIds[index]
    const contentId = contentObjIds[index]
    objects[pageId - 1] =
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] ` +
      `/Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentId} 0 R >>`
    objects[contentId - 1] = `<< /Length ${content.length} >>\nstream\n${content}endstream`
  })

  // Assemble with xref offsets (all bytes are ASCII -> string index = byte offset).
  let out = '%PDF-1.4\n'
  const offsets: number[] = []
  for (let i = 0; i < objects.length; i += 1) {
    offsets.push(out.length)
    out += `${i + 1} 0 obj\n${objects[i]}\nendobj\n`
  }
  const xrefStart = out.length
  out += `xref\n0 ${objects.length + 1}\n`
  out += `0000000000 65535 f \n`
  for (const offset of offsets) out += `${String(offset).padStart(10, '0')} 00000 n \n`
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`

  // Blob from binary string keeps byte offsets exact for ASCII content.
  const bytes = new Uint8Array(out.length)
  for (let i = 0; i < out.length; i += 1) bytes[i] = out.charCodeAt(i) & 0xff
  return new Blob([bytes], { type: 'application/pdf' })
}

/** Trigger a browser download for a Blob. */
export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}
