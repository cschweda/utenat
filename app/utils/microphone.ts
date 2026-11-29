import utenat from '~~/utenat.config'

// AAC first: it plays everywhere, and WebM does not on older iPhones. It is named in full:
// asked only for audio/mp4, Chrome puts Opus in it.
const TYPES = ['audio/mp4;codecs=mp4a.40.2', 'audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/aac']

/** A recorder of speech, in the first kind this browser can make. */
export function makeRecorder(stream: MediaStream): MediaRecorder {
  const audioBitsPerSecond = utenat.recordings.bitsPerSecond
  for (const mimeType of TYPES) {
    if (!MediaRecorder.isTypeSupported?.(mimeType)) continue
    try {
      return new MediaRecorder(stream, { mimeType, audioBitsPerSecond })
    }
    catch {
      // Said to be supported, and not: the next.
    }
  }
  return new MediaRecorder(stream, { audioBitsPerSecond })
}

/** The microphone, or in plain words why not. What is heard stays on this device. */
export async function openMicrophone(): Promise<{ stream: MediaStream } | { problem: string }> {
  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
    debugLog('error', 'Recording not supported in this browser')
    return { problem: 'This browser cannot record. Try a recent Chrome, Edge, Firefox, or Safari.' }
  }
  try {
    return { stream: await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1 } }) }
  }
  catch (e) {
    const name = (e as Error).name
    debugLog('error', `Recording: microphone refused (${name})`, { message: (e as Error).message })
    return { problem: name === 'NotAllowedError'
      ? 'The browser was not allowed to use the microphone. Allow it for utenat.com in the browser\'s site settings, then try again.'
      : name === 'NotFoundError' ? 'No microphone was found.' : `The microphone could not be used (${name}).` }
  }
}
