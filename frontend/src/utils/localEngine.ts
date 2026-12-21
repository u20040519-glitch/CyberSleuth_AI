// =============================================================================
// CYBERSLEUTH AI - Shared local engine dispatcher (browser)
// =============================================================================
// One place that decides which deterministic browser engine handles a file,
// used by the module analysis pages AND by report assembly. Every engine
// works on the actual bytes; unsupported types return null instead of a
// fabricated result.
// =============================================================================

import { analyzeTextLocally, isTextLike } from './localTextForensics'
import { analyzeAudioLocally } from './localAudioForensics'
import { analyzeImageLocally } from './localImageForensics'
import { analyzeApkLocally, isApkLike } from './localApkForensics'

export type LocalEngineOutcome = { engine: string; result: any }

export async function runLocalEngine(file: File): Promise<LocalEngineOutcome | null> {
  const mime = String(file.type || '')
  const name = file.name
  let data: Uint8Array
  try {
    data = new Uint8Array(await file.arrayBuffer())
  } catch {
    return null
  }
  try {
    if (isApkLike(mime, name, data)) {
      return { engine: 'spytrace', result: await analyzeApkLocally(file) }
    }
    if (mime.startsWith('audio/') || /\.(wav|mp3|flac|m4a|ogg|aiff)$/i.test(name)) {
      return { engine: 'voiceproof', result: await analyzeAudioLocally(file) }
    }
    if (isTextLike(mime, name)) {
      return { engine: 'cybersleuth', result: await analyzeTextLocally(file) }
    }
    if (mime.startsWith('image/') || /\.(png|jpe?g|webp|bmp|gif)$/i.test(name)) {
      return { engine: 'deeptrace', result: await analyzeImageLocally(file) }
    }
  } catch {
    return null
  }
  return null
}
