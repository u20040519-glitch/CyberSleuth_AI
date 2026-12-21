// =============================================================================
// CYBERSLEUTH AI - Minimal dependency-free PDF writer
// =============================================================================
// Produces a real, valid PDF (text-only, Helvetica/WinAnsi) from structured
// sections. Used as the client-side fallback for "Download PDF" when the
// server has no rendered file for a report (demo snapshot reports) - the
// content is always built from the actual report/investigation data that is
// loaded, never from invented findings.
// =============================================================================

export interface PdfSection {
  heading: string
  lines: string[]
}

const PAGE_W = 595 // A4 width in points
const PAGE_H = 842 // A4 height in points
const MARGIN_X = 56
const MARGIN_TOP = 64
const MARGIN_BOTTOM = 56
const BODY_SIZE = 9.5
const LINE_H = 13.2
const HEADING_SIZE = 11
const TITLE_SIZE = 16
const WRAP_COLS = 96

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

type Op = { text: string; size: number; bold?: boolean; gap?: number; gapBefore?: number }

function layout(title: string, subtitle: string, sections: PdfSection[]): Op[][] {
  const pages: Op[][] = [[]]
  const push = (op: Op) => {
    const page = pages[pages.length - 1]
    const used = page.reduce((sum, o) => sum + (o.gapBefore ?? 0) + (o.gap ?? LINE_H), 0)
    if (MARGIN_TOP + used + LINE_H > PAGE_H - MARGIN_BOTTOM) pages.push([op])
    else page.push(op)
  }

  for (const line of wrap(title, 70)) push({ text: line, size: TITLE_SIZE, bold: true, gapBefore: 0, gap: 20 })
  for (const line of wrap(subtitle, 90)) push({ text: line, size: BODY_SIZE, gap: 14 })

  for (const section of sections) {
    push({ text: '', size: BODY_SIZE, gapBefore: 8, gap: 4 })
    for (const line of wrap(section.heading, 80)) push({ text: line, size: HEADING_SIZE, bold: true, gap: 14 })
    for (const raw of section.lines) {
      if (raw === '') {
        push({ text: '', size: BODY_SIZE, gap: 6 })
        continue
      }
      for (const line of wrap(raw, WRAP_COLS)) push({ text: line, size: BODY_SIZE, gap: LINE_H })
    }
  }
  return pages
}

function escapeText(text: string): string {
  return sanitize(text)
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
    let y = PAGE_H - MARGIN_TOP
    for (const op of ops) {
      y -= op.gapBefore ?? 0
      y -= op.gap ?? LINE_H
      if (op.text === '') continue
      const font = op.bold ? '/F2' : '/F1'
      stream += `BT ${font} ${op.size} Tf 1 0 0 1 ${MARGIN_X} ${y.toFixed(1)} Tm (${escapeText(op.text)}) Tj ET\n`
    }
    const content = stream
    // Page object is placed at contentObjIds[i] - 1 because ids alternate.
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
