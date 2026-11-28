// Uncaught errors go into the debug log (app/utils/debugLog.ts), when it is on.
export default defineNuxtPlugin((nuxtApp) => {
  nuxtApp.hook('vue:error', (err, _instance, info) => {
    debugLog('error', `Vue error: ${(err as Error)?.message ?? String(err)}`, { info, stack: (err as Error)?.stack?.split('\n').slice(0, 6).join('\n') })
  })
  window.addEventListener('error', (e) => {
    debugLog('error', `Script error: ${e.message}`, { source: e.filename, line: e.lineno, column: e.colno })
  })
  window.addEventListener('unhandledrejection', (e) => {
    const r = e.reason as Error | undefined
    debugLog('error', `Unhandled rejection: ${r?.message ?? String(e.reason)}`, { stack: r?.stack?.split('\n').slice(0, 6).join('\n') })
  })
})
