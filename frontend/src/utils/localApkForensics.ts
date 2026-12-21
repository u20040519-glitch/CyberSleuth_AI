// =============================================================================
// CYBERSLEUTH AI - Local APK forensics engine (browser, static only)
// =============================================================================
// Real static examination of an Android package from its actual bytes:
//   - ZIP central-directory parsing (entries, sizes, compression)
//   - binary AndroidManifest.xml string-pool extraction (permissions,
//     component names, package candidate)
//   - classes*.dex string scanning (network endpoints, sensitive APIs,
//     dynamically-loaded code indicators)
//   - META-INF signing files listing + hashes
//
// The APK is never executed or installed. Everything reported is a string or
// structure that is actually present in the file; risk phrasing stays
// heuristic ("indicators for review"), never a malware verdict.
// =============================================================================

import { sha256Hex } from './localImageForensics'

export interface ApkFinding {
  label: string
  detail: string
  method: 'measured' | 'heuristic'
  severity: 'info' | 'warning' | 'danger'
}

export interface ApkScanResult {
  status: 'completed'
  engine: 'local-apk'
  summary: string
  filename: string
  mime: string
  size: number
  sha256: string
  findings: ApkFinding[]
  limitations: string[]
  metadata: Record<string, string>
}

interface ZipEntry {
  name: string
  method: number
  flags: number
  compressedSize: number
  uncompressedSize: number
  localOffset: number
}

const decoder = new TextDecoder('utf-8', { fatal: false })

// ---------------------------------------------------------------------------
// ZIP central directory (APK is a ZIP container)
// ---------------------------------------------------------------------------
export function listZipEntries(bytes: Uint8Array): ZipEntry[] {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const u16 = (o: number) => dv.getUint16(o, true)
  const u32 = (o: number) => dv.getUint32(o, true)

  // End of central directory: scan the last 64 KiB + 22 bytes.
  let eocd = -1
  const min = Math.max(0, bytes.length - 65558)
  for (let i = bytes.length - 22; i >= min; i--) {
    if (u32(i) === 0x06054b50) {
      eocd = i
      break
    }
  }
  if (eocd < 0) throw new Error('Not a ZIP/APK archive (end-of-central-directory record not found).')
  const count = u16(eocd + 10)
  let offset = u32(eocd + 16)
  const entries: ZipEntry[] = []
  for (let i = 0; i < count; i++) {
    if (offset + 46 > bytes.length || u32(offset) !== 0x02014b50) break
    const nameLen = u16(offset + 28)
    const extraLen = u16(offset + 30)
    const commentLen = u16(offset + 32)
    const name = decoder.decode(bytes.subarray(offset + 46, offset + 46 + nameLen))
    entries.push({
      name,
      method: u16(offset + 10),
      flags: u16(offset + 8),
      compressedSize: u32(offset + 20),
      uncompressedSize: u32(offset + 24),
      localOffset: u32(offset + 42),
    })
    offset += 46 + nameLen + extraLen + commentLen
  }
  return entries
}

/** Read one entry's bytes (stored or deflate) using its local header. */
async function readEntry(bytes: Uint8Array, entry: ZipEntry): Promise<Uint8Array> {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const o = entry.localOffset
  if (dv.getUint32(o, true) !== 0x04034b50) throw new Error(`Bad local header for ${entry.name}`)
  const nameLen = dv.getUint16(o + 26, true)
  const extraLen = dv.getUint16(o + 28, true)
  const start = o + 30 + nameLen + extraLen
  const raw = bytes.subarray(start, start + entry.compressedSize)
  if (entry.method === 0) return raw
  if (entry.method !== 8) throw new Error(`Unsupported compression method ${entry.method} for ${entry.name}`)
  const buffer = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer
  const stream = new Blob([buffer]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

// ---------------------------------------------------------------------------
// Binary AndroidManifest.xml string pool
// ---------------------------------------------------------------------------
function manifestStrings(xml: Uint8Array): string[] {
  // ResChunk header: type u16, headerSize u16, size u32. XML type = 0x0003.
  const dv = new DataView(xml.buffer, xml.byteOffset, xml.byteLength)
  if (dv.getUint16(0, true) !== 0x0003) return []
  let offset = dv.getUint16(2, true) // first child chunk
  const strings: string[] = []
  while (offset + 8 <= xml.length) {
    const type = dv.getUint16(offset, true)
    const headerSize = dv.getUint16(offset + 2, true)
    const chunkSize = dv.getUint32(offset + 4, true)
    if (chunkSize < 8) break
    if (type === 0x0001) {
      const count = dv.getUint32(offset + 8, true)
      const flags = dv.getUint32(offset + 16, true)
      const stringsStart = dv.getUint32(offset + 20, true)
      const utf8 = (flags & 0x100) !== 0
      const offsetsBase = offset + headerSize
      for (let i = 0; i < count && i < 20000; i++) {
        const strOffset = offset + stringsStart + dv.getUint32(offsetsBase + i * 4, true)
        try {
          strings.push(utf8 ? readUtf8String(xml, strOffset) : readUtf16String(xml, strOffset))
        } catch {
          // malformed pool entry - skip rather than fail the whole scan
        }
      }
      break
    }
    offset += chunkSize
  }
  return strings.filter((s) => s.length > 0)
}

function readUtf8String(bytes: Uint8Array, offset: number): string {
  let len = bytes[offset++]
  if (len & 0x80) len = ((len & 0x7f) << 8) | bytes[offset++]
  let byteLen = bytes[offset++]
  if (byteLen & 0x80) byteLen = ((byteLen & 0x7f) << 8) | bytes[offset++]
  return decoder.decode(bytes.subarray(offset, offset + byteLen))
}

function readUtf16String(bytes: Uint8Array, offset: number): string {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let len = dv.getUint16(offset, true)
  offset += 2
  if (len & 0x8000) {
    len = ((len & 0x7fff) << 16) | dv.getUint16(offset, true)
    offset += 2
  }
  let out = ''
  for (let i = 0; i < len; i++) {
    out += String.fromCharCode(dv.getUint16(offset + i * 2, true))
  }
  return out
}

// ---------------------------------------------------------------------------
// DEX string extraction
// ---------------------------------------------------------------------------
function printableRuns(bytes: Uint8Array, minLen = 6): string[] {
  const runs: string[] = []
  let start = -1
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i]
    const printable = b >= 32 && b < 127
    if (printable) {
      if (start < 0) start = i
    } else if (start >= 0) {
      if (i - start >= minLen) runs.push(decoder.decode(bytes.subarray(start, i)))
      start = -1
    }
  }
  if (start >= 0 && bytes.length - start >= minLen) runs.push(decoder.decode(bytes.subarray(start)))
  return runs
}

const NET_PATTERNS = {
  url: /https?:\/\/[^\s"'<>)]+/g,
  ipv4: /\b(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)\b/g,
  email: /[\w.+-]+@[\w-]+\.[\w.-]+/g,
  domain: /\b(?:[a-z0-9-]+\.)+(?:com|net|org|io|in|ru|cn|xyz|top|info|biz)\b/gi,
}

const SENSITIVE_API_TOKENS = [
  'Landroid/telephony/SmsManager;',
  'Landroid/telephony/TelephonyManager;',
  'getDeviceId',
  'getSubscriberId',
  'getSimSerialNumber',
  'Landroid/location/LocationManager;',
  'Landroid/media/MediaRecorder;',
  'Landroid/hardware/Camera;',
  'Landroid/accessibilityservice/AccessibilityService;',
  'Landroid/provider/CallLog;',
  'Landroid/provider/ContactsContract;',
  'Landroid/net/Uri;->parse',
]

const DYNAMIC_CODE_TOKENS = [
  'Ldalvik/system/DexClassLoader;',
  'Ldalvik/system/PathClassLoader;',
  'Ljava/lang/Runtime;->exec',
  'Ljava/lang/ProcessBuilder;->start',
  'Landroid/content/pm/PackageInstaller;',
  'Landroid/security/KeyStore;',
]

// ---------------------------------------------------------------------------
// DEX header + APK signing block
// ---------------------------------------------------------------------------
function dexHeader(dex: Uint8Array): {
  version: string
  strings: number
  types: number
  methods: number
  classes: number
} | null {
  if (dex.length < 112) return null
  const magic = String.fromCharCode(dex[0], dex[1], dex[2], dex[3])
  if (magic !== 'dex\n') return null
  const dv = new DataView(dex.buffer, dex.byteOffset, dex.byteLength)
  return {
    version: String.fromCharCode(dex[4], dex[5], dex[6]),
    strings: dv.getUint32(56, true),
    types: dv.getUint32(64, true),
    methods: dv.getUint32(88, true),
    classes: dv.getUint32(96, true),
  }
}

function indexOfAscii(bytes: Uint8Array, needle: string): number {
  const target = needle.split('').map((c) => c.charCodeAt(0))
  outer: for (let i = 0; i <= bytes.length - target.length; i++) {
    for (let j = 0; j < target.length; j++) {
      if (bytes[i + j] !== target[j]) continue outer
    }
    return i
  }
  return -1
}

// ---------------------------------------------------------------------------
// Main analysis
// ---------------------------------------------------------------------------
export async function analyzeApkBytes(bytes: Uint8Array, filename: string): Promise<ApkScanResult> {
  const sha256 = await sha256Hex(bytes)
  const entries = listZipEntries(bytes)
  const names = entries.map((e) => e.name)
  if (!names.includes('AndroidManifest.xml')) {
    throw new Error('This ZIP is not an Android package: no AndroidManifest.xml entry was found.')
  }

  const dexEntries = entries.filter((e) => /^classes\d*\.dex$/.test(e.name))
  const certEntries = entries.filter((e) => /^META-INF\/.*\.(RSA|DSA|EC)$/i.test(e.name))
  const totalUncompressed = entries.reduce((sum, e) => sum + e.uncompressedSize, 0)
  const resEntries = entries.filter((e) => e.name.startsWith('res/'))
  const assetEntries = entries.filter((e) => e.name.startsWith('assets/'))
  const nativeAbis = [...new Set(entries.map((e) => /^lib\/([^/]+)\//.exec(e.name)?.[1]).filter((x): x is string => !!x))]
  const encryptedEntries = entries.filter((e) => (e.flags & 1) !== 0)
  const hasResourcesArsc = names.includes('resources.arsc')
  const signingBlock = indexOfAscii(bytes, 'APK Sig Block 42') >= 0
  const topEntries = [...entries].sort((a, b) => b.uncompressedSize - a.uncompressedSize).slice(0, 5)

  const manifestEntry = entries.find((e) => e.name === 'AndroidManifest.xml')!
  const manifest = manifestStrings(await readEntry(bytes, manifestEntry))

  const permissions = [...new Set(manifest.filter((s) => s.startsWith('android.permission.')))].sort()
  const declaredPermissions = [...new Set(manifest.filter((s) => /^[a-z][\w.]*\.permission\.[A-Z_]+$/.test(s) && !s.startsWith('android.permission.')))]
  const componentNames = manifest.filter((s) =>
    /^(?:[a-z][\w]*\.)+[A-Z][\w$]*(?:\.[A-Z][\w$]*)*$/.test(s) && !s.startsWith('android.') && !s.startsWith('androidx.') && !s.startsWith('com.android.'),
  )

  // Package candidate: the most common PARENT prefix of component names
  // (com.app.MainActivity -> com.app). Falls back to any dotted prefix.
  const prefixCounts = new Map<string, number>()
  for (const name of componentNames) {
    const parts = name.split('.')
    if (parts.length < 3) continue
    const parent = parts.slice(0, -1).join('.')
    prefixCounts.set(parent, (prefixCounts.get(parent) || 0) + 1)
  }
  if (prefixCounts.size === 0) {
    for (const name of componentNames) {
      const parts = name.split('.')
      for (let i = 2; i <= parts.length - 1; i++) {
        const prefix = parts.slice(0, i).join('.')
        prefixCounts.set(prefix, (prefixCounts.get(prefix) || 0) + 1)
      }
    }
  }
  let packageName: string | null = null
  let best = 0
  for (const [prefix, count] of prefixCounts) {
    if (count > best || (count === best && packageName && prefix.length > packageName.length)) {
      packageName = prefix
      best = count
    }
  }

  // DEX string scan
  const network = { url: new Set<string>(), ipv4: new Set<string>(), email: new Set<string>(), domain: new Set<string>() }
  const sensitiveApis = new Set<string>()
  const dynamicCode = new Set<string>()
  const dexStats = { strings: 0, types: 0, methods: 0, classes: 0, versions: new Set<string>() }
  let dexStrings = 0
  for (const entry of dexEntries) {
    let dex: Uint8Array
    try {
      dex = await readEntry(bytes, entry)
    } catch {
      continue
    }
    const header = dexHeader(dex)
    if (header) {
      dexStats.strings += header.strings
      dexStats.types += header.types
      dexStats.methods += header.methods
      dexStats.classes += header.classes
      dexStats.versions.add(header.version)
    }
    for (const run of printableRuns(dex)) {
      dexStrings++
      for (const [kind, regex] of Object.entries(NET_PATTERNS)) {
        const m = run.match(regex)
        if (m) m.forEach((v) => (network as any)[kind].add(v))
      }
      for (const token of SENSITIVE_API_TOKENS) if (run.includes(token)) sensitiveApis.add(token)
      for (const token of DYNAMIC_CODE_TOKENS) if (run.includes(token)) dynamicCode.add(token)
    }
  }

  const findings: ApkFinding[] = []

  findings.push({
    label: 'Package identity (manifest string pool)',
    detail: packageName
      ? `Package candidate "${packageName}" derived from ${best} component string(s). ${componentNames.length} component name(s) found in the manifest.`
      : 'No package candidate could be derived from the manifest string pool.',
    method: 'heuristic',
    severity: 'info',
  })

  findings.push({
    label: 'Archive structure',
    detail: `${entries.length} ZIP entries, ${dexEntries.length} dex file(s) (${dexEntries.map((e) => e.name).join(', ') || 'none'}), ${(totalUncompressed / 1024).toFixed(1)} KiB uncompressed, ${resEntries.length} resource / ${assetEntries.length} asset entries${nativeAbis.length > 0 ? `, native ABIs: ${nativeAbis.join(', ')}` : ', no native libraries'}, resources.arsc ${hasResourcesArsc ? 'present' : 'absent'}.`,
    method: 'measured',
    severity: dexEntries.length === 0 ? 'warning' : 'info',
  })

  findings.push({
    label: 'DEX code statistics (real headers)',
    detail: dexStats.classes === 0 && dexStats.methods === 0
      ? 'No parsable DEX header was found in the dex entries.'
      : `${dexStats.classes} class definition(s), ${dexStats.methods} method(s), ${dexStats.types} type(s), ${dexStats.strings} string id(s) across ${dexEntries.length} dex file(s); dex version(s) ${[...dexStats.versions].join(', ') || 'unknown'}.`,
    method: 'measured',
    severity: 'info',
  })

  findings.push({
    label: 'Signing scheme',
    detail: `${signingBlock ? 'APK Signing Block (v2/v3) present' : 'No APK Signing Block found (v1/JAR signing only, or unsigned)'}; ${certEntries.length} META-INF certificate file(s). Signature validity is NOT verified in the browser.`,
    method: 'measured',
    severity: signingBlock || certEntries.length > 0 ? 'info' : 'warning',
  })

  if (encryptedEntries.length > 0) {
    findings.push({
      label: 'Encrypted ZIP entries',
      detail: `${encryptedEntries.length} entry(ies) have the encryption flag set: ${encryptedEntries.slice(0, 5).map((e) => e.name).join(', ')} - contents cannot be inspected statically without the password.`,
      method: 'measured',
      severity: 'warning',
    })
  }

  findings.push({
    label: 'Largest entries',
    detail: topEntries.map((e) => `${e.name} (${(e.uncompressedSize / 1024).toFixed(1)} KiB)`).join(', '),
    method: 'measured',
    severity: 'info',
  })

  const componentLike = {
    activities: componentNames.filter((n) => /Activity$/.test(n)),
    services: componentNames.filter((n) => /Service$/.test(n)),
    receivers: componentNames.filter((n) => /Receiver$/.test(n)),
    providers: componentNames.filter((n) => /Provider$/.test(n)),
  }
  findings.push({
    label: 'Component-like manifest names',
    detail: `${componentLike.activities.length} *Activity, ${componentLike.services.length} *Service, ${componentLike.receivers.length} *Receiver, ${componentLike.providers.length} *Provider string(s) found${componentLike.services.length > 0 ? ` (services: ${componentLike.services.slice(0, 4).join(', ')})` : ''}. Names come from the string pool; exported flags are not decoded.`,
    method: 'heuristic',
    severity: componentLike.services.length + componentLike.receivers.length >= 5 ? 'warning' : 'info',
  })

  const dangerous = permissions.filter((p) =>
    /SMS|CALL|CONTACTS|LOCATION|CAMERA|RECORD_AUDIO|READ_PHONE|READ_EXTERNAL|SYSTEM_ALERT|ACCESSIBILITY|PACKAGE_USAGE|QUERY_ALL|MANAGE_EXTERNAL/.test(p),
  )
  findings.push({
    label: 'Requested Android permissions',
    detail: permissions.length === 0
      ? 'No android.permission.* strings found in the manifest string pool.'
      : `${permissions.length} permission(s); ${dangerous.length} in sensitive groups: ${dangerous.slice(0, 10).join(', ')}${dangerous.length > 10 ? '…' : ''}.`,
    method: 'measured',
    severity: dangerous.length >= 6 ? 'warning' : 'info',
  })

  if (declaredPermissions.length > 0) {
    findings.push({
      label: 'Custom declared permissions',
      detail: declaredPermissions.slice(0, 8).join(', ') + (declaredPermissions.length > 8 ? '…' : ''),
      method: 'measured',
      severity: 'info',
    })
  }

  const netCount = Object.values(network).reduce((n, set) => n + set.size, 0)
  const netSample = [...network.url, ...network.domain, ...network.ipv4].slice(0, 8)
  findings.push({
    label: 'Embedded network endpoints (dex strings)',
    detail: netCount === 0
      ? 'No URL/domain/IP strings found in dex code.'
      : `${netCount} unique indicator(s) from ${dexStrings} dex string(s): ${netSample.join(', ')}${netCount > 8 ? '…' : ''}`,
    method: 'measured',
    severity: netCount > 0 ? 'warning' : 'info',
  })

  if (dynamicCode.size > 0) {
    findings.push({
      label: 'Dynamic-code / process execution indicators',
      detail: `API references present: ${[...dynamicCode].join(', ')}. Presence in the string table is an indicator for review - it does not prove the code path executes.`,
      method: 'heuristic',
      severity: 'warning',
    })
  } else {
    findings.push({
      label: 'Dynamic-code / process execution indicators',
      detail: 'None of the tracked dynamic-loading or shell-execution API references were found in dex strings.',
      method: 'heuristic',
      severity: 'info',
    })
  }

  findings.push({
    label: 'Sensitive-data API references',
    detail: sensitiveApis.size === 0
      ? 'No tracked sensitive API references (SMS, telephony, location, camera, accessibility, contacts) found in dex strings.'
      : `${sensitiveApis.size} tracked reference(s): ${[...sensitiveApis].join(', ')}. Referenced APIs indicate capability, not actual collection.`,
    method: 'heuristic',
    severity: sensitiveApis.size >= 4 ? 'warning' : 'info',
  })

  const certHashes: string[] = []
  for (const cert of certEntries) {
    try {
      certHashes.push(`${cert.name} (${(await sha256Hex(await readEntry(bytes, cert))).slice(0, 16)}…)`)
    } catch {
      certHashes.push(cert.name)
    }
  }
  findings.push({
    label: 'Signing material (META-INF)',
    detail: certEntries.length === 0
      ? 'No META-INF certificate file found - the package may be unsigned or v2/v3-signed only.'
      : `${certEntries.length} certificate file(s): ${certHashes.join(', ')}. Signature validity is NOT verified in the browser.`,
    method: 'measured',
    severity: certEntries.length === 0 ? 'warning' : 'info',
  })

  // Heuristic review band - explicitly not a malware verdict.
  let score = 0
  if (dangerous.length >= 6) score += 2
  else if (dangerous.length >= 3) score += 1
  if (netCount > 0) score += 1
  if (dynamicCode.size > 0) score += 1
  if (sensitiveApis.size >= 4) score += 1
  const band = score >= 4 ? 'elevated review band' : score >= 2 ? 'moderate review band' : 'low review band'
  findings.push({
    label: 'Heuristic review band',
    detail: `${band} (score ${score}). This is a count of indicators - it is NOT a malware verdict and cannot clear a package either.`,
    method: 'heuristic',
    severity: score >= 4 ? 'warning' : 'info',
  })

  const summary = `APK static scan: ${entries.length} entries, ${dexEntries.length} dex, ${permissions.length} permissions (${dangerous.length} sensitive), ${netCount} network indicator(s), band: ${band}.`

  return {
    status: 'completed',
    engine: 'local-apk',
    summary,
    filename,
    mime: 'application/vnd.android.package-archive',
    size: bytes.length,
    sha256,
    findings,
    limitations: [
      'Static string/structure analysis only - the package is never executed or installed.',
      'The binary manifest is read through its string pool; per-attribute values (version, exported flags) are not fully decoded.',
      'Signing certificates are listed and hashed, not cryptographically verified.',
      'Indicator counts do not prove malicious behaviour and cannot declare a package safe.',
    ],
    metadata: {
      engine: 'local-apk',
      sha256,
      zip_entries: String(entries.length),
      dex_files: String(dexEntries.length),
      dex_classes: String(dexStats.classes),
      dex_methods: String(dexStats.methods),
      dex_strings: String(dexStats.strings),
      dex_versions: [...dexStats.versions].join(',') || 'unknown',
      signing_block: signingBlock ? 'v2/v3' : 'none',
      res_entries: String(resEntries.length),
      asset_entries: String(assetEntries.length),
      native_abis: nativeAbis.join(',') || 'none',
      resources_arsc: hasResourcesArsc ? 'yes' : 'no',
      encrypted_entries: String(encryptedEntries.length),
      uncompressed_kib: (totalUncompressed / 1024).toFixed(1),
      package_candidate: packageName ?? 'unknown',
      permissions: String(permissions.length),
      sensitive_permissions: String(dangerous.length),
      network_indicators: String(netCount),
      sensitive_api_refs: String(sensitiveApis.size),
      dynamic_code_refs: String(dynamicCode.size),
      certificate_files: String(certEntries.length),
      review_band: band,
    },
  }
}

export async function analyzeApkLocally(file: File): Promise<ApkScanResult> {
  const bytes = new Uint8Array(await file.arrayBuffer())
  return analyzeApkBytes(bytes, file.name)
}

export function isApkLike(mime: string, filename: string, bytes?: Uint8Array): boolean {
  const m = mime.toLowerCase()
  const f = filename.toLowerCase()
  if (m.includes('android.package') || f.endsWith('.apk')) return true
  if (bytes && bytes.length > 4 && bytes[0] === 0x50 && bytes[1] === 0x4b) return true
  return false
}
