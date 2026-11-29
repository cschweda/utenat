/** The type to record in: what this browser supports (Chrome: webm/opus; Safari: mp4/aac). */
export function recordingType(): string | undefined {
  for (const t of ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/aac']) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported?.(t)) return t
  }
  return undefined
}

/** The microphone, or in plain words why not. What is heard stays on this device. */
export async function openMicrophone(): Promise<{ stream: MediaStream } | { problem: string }> {
  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
    debugLog('error', 'Recording not supported in this browser')
    return { problem: 'This browser cannot record. Try a recent Chrome, Edge, Firefox, or Safari.' }
  }
  try {
    return { stream: await navigator.mediaDevices.getUserMedia({ audio: true }) }
  }
  catch (e) {
    const name = (e as Error).name
    debugLog('error', `Recording: microphone refused (${name})`, { message: (e as Error).message })
    return { problem: name === 'NotAllowedError'
      ? 'The browser was not allowed to use the microphone. Allow it for utenat.com in the browser\'s site settings, then try again.'
      : name === 'NotFoundError' ? 'No microphone was found.' : `The microphone could not be used (${name}).` }
  }
}
