// Registers the service worker (scripts/sw-template.js) so the app reads and drills with
// no connection. Not in development, where the files change on every edit.
export default defineNuxtPlugin(() => {
  if (import.meta.dev || !('serviceWorker' in navigator)) return
  const register = () => navigator.serviceWorker.register('/sw.js', { scope: '/' })
    .catch((e: Error) => debugLog('error', `Service worker not registered: ${e.message}`))
  // The page may have finished loading before this plugin ran (a client-rendered app).
  if (document.readyState === 'complete') register()
  else window.addEventListener('load', register, { once: true })
})
