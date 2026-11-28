// =====================================================================================
// utenat.config.ts: every sitewide setting Utenat has, in one place.
//
// Everything that reads a setting reads it from here: the Nuxt app, nuxt.config.ts,
// the converter, the static server used in tests, Playwright, the deploy script
// (rebuild.sh, through scripts/config-get.ts), and the nginx config (generated from
// this file by scripts/nginx-conf.ts). Add every new setting here too, with a note
// saying what it does and whether it is safe to change.
//
// Each setting is marked:
//
//   [safe]   Change it freely. The tests and the next deploy pick it up.
//   [care]   Safe to change, but the note says what else moves with it.
//   [fixed]  Leave it alone unless you are changing the thing the note names.
//            Changing it breaks saved data, links, the deploy, or the tests.
//
// After editing:
//   pnpm check          type check, unit tests, build, browser tests
//   pnpm nginx-conf     if you changed `headers` or `deploy`; then paste
//                       deploy/nginx/utenat.conf into Forge (docs/DEPLOY.md)
//   pnpm convert        if you changed `libraries`
//
// Never put a secret here. This file is bundled into the page every visitor loads.
//
// Not here, on purpose: the look. Colors, type, and spacing live in design/tokens.css,
// and the mockups in design/ are the source of truth for them (docs/UI.md).
// =====================================================================================

const config = {
  // ---------------------------------------------------------------------------------
  // The site: what browsers, phones, and search engines are told.
  // ---------------------------------------------------------------------------------
  site: {
    /** [safe] The name in the browser tab and the web app manifest. */
    name: 'Utenat',
    /** [safe] The name under the Home Screen icon. Keep it short: iOS cuts it at about 12 characters. */
    shortName: 'utenat',
    /** [safe] The description in the page head and the manifest. */
    description: 'Read Shakespeare, Donne, Milton, and your own texts, and learn them by heart.',
    /**
     * [care] The public address. rebuild.sh checks it after every deploy, so it must
     * be the address nginx serves. Change it only when the domain changes, together
     * with DNS and the Forge site (docs/DEPLOY.md).
     */
    url: 'https://utenat.com',
  },

  // ---------------------------------------------------------------------------------
  // Themes. The colors themselves are in design/tokens.css.
  // ---------------------------------------------------------------------------------
  theme: {
    /** [safe] The theme a first-time visitor sees: 'dark' or 'light'. */
    default: 'dark' as 'dark' | 'light',
    /**
     * [care] The browser chrome color for each theme (the theme-color tag and the
     * manifest). Each must equal --bg for that theme in design/tokens.css; a unit test
     * fails if they drift. Change tokens.css first, then these.
     */
    chrome: { dark: '#0B0B0C', light: '#F4F4F2' },
    /**
     * [fixed] Where the chosen theme is remembered in the browser. Changing it makes
     * every returning visitor's choice reset to the default once.
     */
    storageKey: 'utenat-theme',
  },

  // ---------------------------------------------------------------------------------
  // Reading. Takes effect in milestone 4 (the reader).
  // ---------------------------------------------------------------------------------
  reader: {
    /** [safe] The range of the text size setting, as a multiple of the mockups' 26px verse. */
    textScale: { min: 0.8, max: 1.6, default: 1, step: 0.1 },
    /** [safe] The range of the line spacing setting, as a multiple of the mockups' spacing. */
    lineSpacing: { min: 1, max: 1.6, default: 1, step: 0.1 },
  },

  // ---------------------------------------------------------------------------------
  // Say it. Takes effect in milestone 5.
  // ---------------------------------------------------------------------------------
  voice: {
    /** [safe] Preferred voice language per library, first match wins. "en-GB" is British English. */
    preferredLang: { shakespeare: 'en-GB', donne: 'en-GB', milton: 'en-GB', mine: 'en-US' } as Record<string, string>,
    /** [safe] Speech rate: 1 is the voice's normal speed. */
    rate: { min: 0.5, max: 1.5, default: 0.9, step: 0.05 },
    /**
     * [fixed] Voices computed on a vendor's servers send the text there. They stay
     * off until the user switches them on, and need a second opt-in for their own
     * texts. This is the privacy promise in docs/DESIGN.md; don't change it here.
     */
    remoteVoicesOffByDefault: true,
    /**
     * [safe] Two voices take turns: the voice switches whenever the speaker changes, so
     * you can hear where one speech ends and the next begins. The second voice is chosen
     * in the voice picker; by default it is another device voice in the same accent, or
     * failing that the same language. Can be turned off in the picker.
     */
    alternateSpeakers: true,
    /**
     * [safe] Select some words in the reader (drag across them, or long-press on a
     * phone) and exactly those words are read once, with a "Listen again" button to
     * repeat them. The default for a new browser; each person can turn it off in the
     * voice picker.
     */
    sayOnSelect: true,
    /** [safe] What a voice says when you press Preview in the voice picker. */
    previewText: 'If it were done when ’tis done, then ’twere well it were done quickly.',
    /**
     * [safe] The pronunciation table: how elisions and old forms are respelled for the
     * voice only. The screen always shows the text as printed. Device voices read "th’"
     * as letters and stumble on "o’er"; these respellings are for hearing the sense,
     * not for an actor's reading (docs/DESIGN.md). Matched as whole words, ignoring
     * case; the apostrophe can be ’ or '. Add a pair when a voice gets a word wrong.
     */
    pronunciation: [
      ['th’', 'the'],
      ['i’', 'in'],
      ['o’', 'of'],
      ['o’er', 'ore'],
      ['e’er', 'air'],
      ['ne’er', 'nair'],
      ['e’en', 'een'],
      ['ta’en', 'tane'],
      ['’tis', 'tiz'],
      ['’twas', 'twuz'],
      ['’twere', 'twer'],
      ['’twill', 'twill'],
      ['’gainst', 'gainst'],
      ['’em', 'em'],
    ] as [string, string][],
    /**
     * [safe] A final "-èd" is said as its own syllable ("oppressèd" → "oppress-ed").
     * Device voices otherwise skip the accent, and the meter with it.
     */
    sayAccentedEd: true,
  },

  // ---------------------------------------------------------------------------------
  // Drills and review. Takes effect in milestones 3 and 6.
  // ---------------------------------------------------------------------------------
  drills: {
    /** [safe] How many words each press of "Line!" reveals. Never past the end of the line. */
    promptWords: 3,
    /**
     * [care] Review boxes: days until a drill unit is due again in each box. Box 1 is
     * "next session" (0 days). Said without help moves a unit up one box, a prompt
     * moves it down one, a miss sends it to box 1 (docs/DESIGN.md, Practice modes).
     * Saved progress stores box numbers, so you can change the intervals freely, but
     * removing boxes moves units in the removed boxes to the last one.
     */
    reviewIntervalsDays: [0, 1, 3, 7, 21],
    /**
     * [care] A passage counts as memorized when every unit in it has reached this box
     * (1-based). Box 4 means clean recitals on at least three separate days. This is
     * the measure for the phase 1 test.
     */
    memorizedBox: 4,
    /**
     * [safe] The trouble-spot bar beside each line counts how many of a drill unit's
     * most recent attempts needed a prompt or were missed. This is how many attempts
     * it looks back over, so old trouble fades as you get a line right.
     */
    troubleWindow: 10,
    /**
     * [safe] How many troubled attempts (within troubleWindow) light each of the bar's
     * five steps. With [1, 2, 3, 5, 8]: one gives step 1, two step 2, three or four
     * step 3, five to seven step 4, eight or more step 5. None shows no bar.
     */
    troubleSteps: [1, 2, 3, 5, 8],
  },

  // ---------------------------------------------------------------------------------
  // Libraries: the texts that ship with the app.
  // ---------------------------------------------------------------------------------
  libraries: {
    shakespeare: {
      /** [safe] The library's name as shown. */
      title: 'Shakespeare',
      /**
       * [care] Source files to convert, in the order they are listed, and their output
       * names. The output name becomes part of each play's address and of saved data;
       * once a play is published, don't rename it.
       */
      works: [
        { source: 'Mac.xml', slug: 'macbeth', title: 'Macbeth', author: 'William Shakespeare' },
        { source: 'Ham.xml', slug: 'hamlet', title: 'Hamlet', author: 'William Shakespeare' },
        { source: 'Lr.xml', slug: 'king-lear', title: 'King Lear', author: 'William Shakespeare' },
        { source: 'AYL.xml', slug: 'as-you-like-it', title: 'As You Like It', author: 'William Shakespeare' },
        { source: 'R2.xml', slug: 'richard-ii', title: 'Richard II', author: 'William Shakespeare' },
        { source: 'R3.xml', slug: 'richard-iii', title: 'Richard III', author: 'William Shakespeare' },
      ],
      /** [fixed] Where the converter reads the Folger XML and writes the JSON. */
      sourceDir: 'sources/folger/folger-xml',
      outDir: 'libraries/shakespeare',
      /** [fixed] The license the Folger text carries. Set by Folger, not by us. */
      license: 'CC BY-NC 3.0',
      licenseUrl: 'https://creativecommons.org/licenses/by-nc/3.0/',
      /**
       * [care] The credit line the license requires to be shown with the text. The
       * license requires credit to Folger Digital Texts, a link to the license, and a
       * note that the text was changed; keep all three if you reword it.
       */
      credit: 'Shakespeare texts from Folger Digital Texts, edited by Barbara A. Mowat and Paul Werstine, Folger Shakespeare Library. Converted for Utenat; the words and punctuation are not altered.',
    },
  },

  // ---------------------------------------------------------------------------------
  // My texts: what you paste or upload. Stored only in this browser and your backups.
  // ---------------------------------------------------------------------------------
  mine: {
    /** [safe] The library's name as shown. */
    title: 'My texts',
    /**
     * [safe] A line longer than this many characters is taken as unbroken prose and
     * drilled a sentence at a time; shorter lines are drilled a line at a time. Applies
     * when a text is added; texts already added keep how they were split.
     */
    proseLineLength: 100,
    /** [safe] The longest text accepted, in characters (about 40 pages). */
    maxLength: 200_000,
  },

  // ---------------------------------------------------------------------------------
  // Backups: one file holding everything saved in this browser.
  // ---------------------------------------------------------------------------------
  backup: {
    /**
     * [safe] Suggest a backup once this many drill results have been recorded since the
     * last one (or since the start, if there has never been one).
     */
    promptAfterResults: 25,
    /** [safe] Or once this many days have passed since the last backup, if anything new was saved. */
    promptAfterDays: 7,
    /** [fixed] The backup file's format version. Raise it only with a migration in app/storage/backup.ts. */
    formatVersion: 1,
  },

  // ---------------------------------------------------------------------------------
  // HTTP headers, served by nginx in production and by scripts/serve-static.mjs in
  // the tests. After a change: pnpm nginx-conf, then paste the result into Forge.
  // ---------------------------------------------------------------------------------
  headers: {
    /**
     * [care] The Content Security Policy. connect-src 'self' is how the browser
     * enforces "the app talks only to this site" (docs/DESIGN.md, Privacy). Loosening
     * it is a privacy decision, not a setting: add a source only with a reason.
     * 'unsafe-inline' on scripts is needed by the small inline scripts Nuxt and the
     * theme loader put in the page.
     */
    contentSecurityPolicy: [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob:",
      "font-src 'self'",
      "connect-src 'self'",
      "media-src 'self' blob:",
      "object-src 'none'",
      "base-uri 'self'",
      "frame-ancestors 'none'",
      "form-action 'self'",
    ].join('; '),
    /** [safe] The other security headers. */
    other: {
      'X-Frame-Options': 'DENY',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'Permissions-Policy': 'camera=(), geolocation=(), microphone=()',
    } as Record<string, string>,
    /**
     * [fixed] Cache-Control. Build assets and play data have content hashes in their
     * names, so they can be cached for a year; everything else is checked on each
     * visit so a deploy shows at once. Shortening the long one is harmless; making
     * the short one longer means visitors keep seeing an old build.
     */
    cache: {
      longPaths: ['/_nuxt/', '/data/'],
      long: 'public, max-age=31536000, immutable',
      short: 'no-cache',
    },
  },

  // ---------------------------------------------------------------------------------
  // Deploy (rebuild.sh, on the droplet). Environment variables of the same meaning
  // (UTENAT_PUBLIC_URL and so on) override these for a single run.
  // ---------------------------------------------------------------------------------
  deploy: {
    /** [safe] How many releases rebuild.sh keeps for --rollback. */
    keepReleases: 5,
    /** [safe] A spare port on the droplet for checking a release before it goes live. */
    checkPort: 4180,
    /** [safe] Where rebuild.sh writes a log per run, relative to the deploy user's home. */
    logDir: 'deploy-logs/utenat',
    /**
     * [safe] Paths that must answer 200, before and after a release goes live. Add a
     * path when a new kind of page appears (a play's reading view, for example).
     */
    smokePaths: ['/', '/200.html', '/manifest.webmanifest', '/icons/icon-192.png', '/icons/apple-touch-icon.png', '/version.json', '/shakespeare/macbeth/1.7'],
    /**
     * [fixed] The Forge site's id, used in its nginx include and log lines. It
     * changes only if the site is deleted and created again in Forge.
     */
    forgeSiteId: 3525803,
  },

  // ---------------------------------------------------------------------------------
  // Local development and tests.
  // ---------------------------------------------------------------------------------
  dev: {
    /** [safe] The port `pnpm serve` and the Playwright tests serve the built site on. */
    servePort: 4173,
  },
} as const

export type UtenatConfig = typeof config
export default config
