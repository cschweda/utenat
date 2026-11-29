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
  /**
   * [care] The off switch for a library: its id here takes it off the site at the next deploy
   * (about a minute after a push, or a commit made on github.com). Its texts are no longer
   * published or listed, and offline copies are deleted the next time each browser opens the
   * site. Nothing a reader saved is deleted, and it all comes back with the library. To take
   * The Waste Land off: ['eliot']. It does not remove the text from the public repository.
   */
  librariesOff: [] as string[],

  /**
   * [care] The off switch for the Yale Shakespeare's notes, by play: ['hamlet'] takes Hamlet's
   * off the site at the next deploy, ['*'] takes off every one. The plays themselves stay. As
   * with librariesOff, it does not remove the notes from the public repository.
   */
  scholarlyNotesOff: [] as string[],

  /**
   * [care] The off switch for Schmidt's Shakespeare-Lexicon: true takes it off the site at the
   * next deploy, every entry of it. As with the others, it does not remove the entries from the
   * public repository (libraries/lexicon/LICENSE.md says what its source publishes about rights).
   */
  lexiconOff: false as boolean,

  /**
   * [care] The off switch for linking two devices (docs/LINK.md): true takes it off the Backup
   * page at the next deploy. Stopping the relay's daemon in Forge ends it at once. Off until it
   * has been reviewed; when it goes on, the privacy promises on the pages change the same day.
   */
  linkOff: true as boolean,

  /**
   * [care] While linkOff is true, linking can still be tried at /backup?link=<this>, an address
   * that nothing on the site leads to. It is not a password: anyone told it, or reading this
   * file, can use it. '' takes the preview off. Not used once linkOff is false.
   */
  linkPreview: 'try' as string,

  // ---------------------------------------------------------------------------------
  // Linking two devices with a code (docs/LINK.md). The relay (relay/server.ts) keeps
  // everything in memory. A change here needs its daemon restarted in Forge.
  // ---------------------------------------------------------------------------------
  link: {
    /** [care] The relay's port, on 127.0.0.1 only. Change it with nginx (`pnpm nginx-conf`). */
    port: 4190,
    /** [safe] How long a code can be typed, in seconds. */
    codeSeconds: 300,
    /** [safe] The longest a link may last once joined, in seconds. */
    linkSeconds: 1800,
    /** [safe] A joined link ends when either device has not been heard from for this long. */
    silentSeconds: 90,
    /** [care] How long a request may wait for the other device. Must be under nginx's 40 seconds. */
    waitSeconds: 25,
    /** [safe] How long a device may take to receive one piece, in seconds; then the link is lost. */
    deliverySeconds: 60,
    /** [fixed] The largest piece of a backup, in bytes; both devices and the relay agree on it. */
    pieceBytes: 262_144,
    /** [safe] The most one device may send the other, in bytes. */
    maxBytes: 300_000_000,
    /** [safe] Links open at once. */
    maxLinks: 50,
    /** [safe] The most the relay holds in memory at once, for every link, in bytes. */
    maxHeldBytes: 64_000_000,
    /** [safe] New links, and wrong codes, allowed from one address in ten minutes. */
    newPerAddress: 20,
    wrongPerAddress: 10,
    /** [safe] Wrong codes from everyone in a minute, past which none is accepted until the next. */
    wrongPerMinute: 100,
    /** [safe] Links one address may have open, and requests it may have waiting, at once. A whole IPv6 /48 may have twice these, and twice newPerAddress. */
    openPerAddress: 6,
    requestsPerAddress: 30,
  },

  // ---------------------------------------------------------------------------------
  // The site: what browsers, phones, and search engines are told.
  // ---------------------------------------------------------------------------------
  site: {
    /** [safe] The public source repository, linked in the bottom bar and on the Security page. */
    repo: 'https://github.com/cschweda/utenat',
    /** [safe] The changelog, as people read it on GitHub. */
    changelog: 'https://github.com/cschweda/utenat/blob/main/CHANGELOG.md',
    /** [safe] The name in the browser tab and the web app manifest. */
    name: 'Utenat',
    /** [safe] The name under the Home Screen icon. Keep it short: iOS cuts it at about 12 characters. */
    shortName: 'utenat',
    /** [safe] The description in the page head and the manifest. */
    description: 'Read the King James Bible, Shakespeare, Donne, Milton, Blake, Whitman, Eliot, and your own texts, and learn them by heart.',
    /**
     * [care] The social card shown when a link is shared: a file in public/, drawn from
     * assets/og/og.html by `node assets/og/render.mjs`, which also writes the README's copy.
     * `alt` says what it shows; change both together.
     */
    card: {
      file: 'og-image.png',
      width: 1200,
      height: 630,
      alt: 'utenat: read it, hear it, drill it, and learn it by heart. KJV, Shakespeare, Donne, Milton, Blake, Whitman, Eliot, plus your own texts. Two lines of Macbeth with their stress marks, and the play’s scenes as a grid of boxes.',
    },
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
    /** [safe] The theme a first-time visitor sees: 'dark', 'light', or 'contrast'. */
    default: 'dark' as 'dark' | 'light' | 'contrast',
    /**
     * [care] The browser chrome color for each theme (the theme-color tag and the
     * manifest). Each must equal --bg for that theme in design/tokens.css; a unit test
     * fails if they drift. Change tokens.css first, then these.
     */
    chrome: { dark: '#0B0B0C', light: '#F4F4F2', contrast: '#000000' },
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
    preferredLang: { shakespeare: 'en-GB', donne: 'en-GB', milton: 'en-GB', blake: 'en-GB', mine: 'en-US' } as Record<string, string>,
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
     * [safe] The default pair of voices, until the reader picks their own: one male, one
     * female, never an online voice. The point is not to cast the part but to make each
     * change of speaker easy to hear, so the speeches do not run together as one voice.
     * Voice 1 (the first speaker, and everything when voices do not alternate) is the first
     * male voice found on the device in the library's language; voice 2 is the first voice
     * of the other kind in the same language. Names are in order of preference, clearest
     * first, and match a device voice that starts with them ("Daniel" matches "Daniel
     * (Enhanced)"; "Microsoft George" matches "Microsoft George - English (United
     * Kingdom)"). Apple, Windows, and Chrome voices are listed; add others freely.
     */
    voicesByKind: {
      male: ['Daniel', 'Arthur', 'Oliver', 'Malcolm', 'George', 'Microsoft George', 'Microsoft Ryan', 'Microsoft Thomas', 'Microsoft Alfie', 'Google UK English Male', 'Alex', 'Aaron', 'Fred', 'Tom', 'Gordon', 'Lee', 'Rishi', 'Microsoft Guy', 'Microsoft David', 'Microsoft Mark'],
      female: ['Serena', 'Kate', 'Martha', 'Stephanie', 'Hazel', 'Susan', 'Microsoft Hazel', 'Microsoft Susan', 'Microsoft Libby', 'Microsoft Sonia', 'Microsoft Maisie', 'Google UK English Female', 'Fiona', 'Moira', 'Tessa', 'Karen', 'Samantha', 'Victoria', 'Allison', 'Ava', 'Microsoft Aria', 'Microsoft Jenny', 'Microsoft Zira'],
    } as { male: string[], female: string[] },
    /**
     * [safe] Apple's joke voices: never used unless you choose one yourself, in Say it or in a
     * rehearsal. Matched at the start of the name.
     */
    jokeVoices: ['Albert', 'Bad News', 'Bahh', 'Bells', 'Boing', 'Bubbles', 'Cellos', 'Deranged', 'Good News', 'Hysterical', 'Jester', 'Organ', 'Pipe Organ', 'Superstar', 'Trinoids', 'Whisper', 'Wobble', 'Zarvox'] as string[],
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
     * [safe] Build: for a passage without beats, how many printed lines each stage adds.
     * A passage with two or more beats adds a beat at a time instead.
     */
    buildGroupLines: 4,
    /** [safe] Listen: how many times a passage is read by default, and the pause between readings. */
    listen: { repeats: 5, gapSeconds: 2, repeatChoices: [1, 3, 5, 10], gapChoices: [0, 2, 5] },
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
      /** [safe] The line under the library's name on the library page. */
      byline: 'William Shakespeare, 1564–1616',
      /**
       * [care] Source files to convert, in the order they are listed, and their output
       * names. The output name becomes part of each play's address and of saved data;
       * once a play is published, don't rename it. `group` is the heading it is listed
       * under on the library page; works of a group are kept together.
       */
      works: [
        // Tragedies
        { source: 'Mac.xml', slug: 'macbeth', title: 'Macbeth', author: 'William Shakespeare', group: 'Tragedies' },
        { source: 'Ham.xml', slug: 'hamlet', title: 'Hamlet', author: 'William Shakespeare', group: 'Tragedies' },
        { source: 'Lr.xml', slug: 'king-lear', title: 'King Lear', author: 'William Shakespeare', group: 'Tragedies' },
        { source: 'Oth.xml', slug: 'othello', title: 'Othello', author: 'William Shakespeare', group: 'Tragedies' },
        { source: 'Rom.xml', slug: 'romeo-and-juliet', title: 'Romeo and Juliet', author: 'William Shakespeare', group: 'Tragedies' },
        { source: 'JC.xml', slug: 'julius-caesar', title: 'Julius Caesar', author: 'William Shakespeare', group: 'Tragedies' },
        { source: 'Ant.xml', slug: 'antony-and-cleopatra', title: 'Antony and Cleopatra', author: 'William Shakespeare', group: 'Tragedies' },
        { source: 'Cor.xml', slug: 'coriolanus', title: 'Coriolanus', author: 'William Shakespeare', group: 'Tragedies' },
        { source: 'Tim.xml', slug: 'timon-of-athens', title: 'Timon of Athens', author: 'William Shakespeare', group: 'Tragedies' },
        { source: 'Tit.xml', slug: 'titus-andronicus', title: 'Titus Andronicus', author: 'William Shakespeare', group: 'Tragedies' },
        { source: 'Tro.xml', slug: 'troilus-and-cressida', title: 'Troilus and Cressida', author: 'William Shakespeare', group: 'Tragedies' },
        // Histories
        { source: 'R2.xml', slug: 'richard-ii', title: 'Richard II', author: 'William Shakespeare', group: 'Histories' },
        { source: '1H4.xml', slug: 'henry-iv-part-1', title: 'Henry IV, Part 1', author: 'William Shakespeare', group: 'Histories' },
        { source: '2H4.xml', slug: 'henry-iv-part-2', title: 'Henry IV, Part 2', author: 'William Shakespeare', group: 'Histories' },
        { source: 'H5.xml', slug: 'henry-v', title: 'Henry V', author: 'William Shakespeare', group: 'Histories' },
        { source: '1H6.xml', slug: 'henry-vi-part-1', title: 'Henry VI, Part 1', author: 'William Shakespeare', group: 'Histories' },
        { source: '2H6.xml', slug: 'henry-vi-part-2', title: 'Henry VI, Part 2', author: 'William Shakespeare', group: 'Histories' },
        { source: '3H6.xml', slug: 'henry-vi-part-3', title: 'Henry VI, Part 3', author: 'William Shakespeare', group: 'Histories' },
        { source: 'R3.xml', slug: 'richard-iii', title: 'Richard III', author: 'William Shakespeare', group: 'Histories' },
        { source: 'Jn.xml', slug: 'king-john', title: 'King John', author: 'William Shakespeare', group: 'Histories' },
        { source: 'H8.xml', slug: 'henry-viii', title: 'Henry VIII', author: 'William Shakespeare', group: 'Histories' },
        // Comedies
        { source: 'AYL.xml', slug: 'as-you-like-it', title: 'As You Like It', author: 'William Shakespeare', group: 'Comedies' },
        { source: 'MND.xml', slug: 'a-midsummer-nights-dream', title: 'A Midsummer Night’s Dream', author: 'William Shakespeare', group: 'Comedies' },
        { source: 'TN.xml', slug: 'twelfth-night', title: 'Twelfth Night', author: 'William Shakespeare', group: 'Comedies' },
        { source: 'Ado.xml', slug: 'much-ado-about-nothing', title: 'Much Ado About Nothing', author: 'William Shakespeare', group: 'Comedies' },
        { source: 'MV.xml', slug: 'the-merchant-of-venice', title: 'The Merchant of Venice', author: 'William Shakespeare', group: 'Comedies' },
        { source: 'MM.xml', slug: 'measure-for-measure', title: 'Measure for Measure', author: 'William Shakespeare', group: 'Comedies' },
        { source: 'AWW.xml', slug: 'alls-well-that-ends-well', title: 'All’s Well That Ends Well', author: 'William Shakespeare', group: 'Comedies' },
        { source: 'Err.xml', slug: 'the-comedy-of-errors', title: 'The Comedy of Errors', author: 'William Shakespeare', group: 'Comedies' },
        { source: 'LLL.xml', slug: 'loves-labors-lost', title: 'Love’s Labor’s Lost', author: 'William Shakespeare', group: 'Comedies' },
        { source: 'Wiv.xml', slug: 'the-merry-wives-of-windsor', title: 'The Merry Wives of Windsor', author: 'William Shakespeare', group: 'Comedies' },
        { source: 'Shr.xml', slug: 'the-taming-of-the-shrew', title: 'The Taming of the Shrew', author: 'William Shakespeare', group: 'Comedies' },
        { source: 'TGV.xml', slug: 'the-two-gentlemen-of-verona', title: 'The Two Gentlemen of Verona', author: 'William Shakespeare', group: 'Comedies' },
        // Romances
        { source: 'Tmp.xml', slug: 'the-tempest', title: 'The Tempest', author: 'William Shakespeare', group: 'Romances' },
        { source: 'WT.xml', slug: 'the-winters-tale', title: 'The Winter’s Tale', author: 'William Shakespeare', group: 'Romances' },
        { source: 'Cym.xml', slug: 'cymbeline', title: 'Cymbeline', author: 'William Shakespeare', group: 'Romances' },
        { source: 'Per.xml', slug: 'pericles', title: 'Pericles', author: 'William Shakespeare', group: 'Romances' },
        { source: 'TNK.xml', slug: 'the-two-noble-kinsmen', title: 'The Two Noble Kinsmen', author: 'William Shakespeare', group: 'Romances' },
        // Poems
        { source: 'Son.xml', slug: 'sonnets', title: 'Sonnets', author: 'William Shakespeare', group: 'Poems', kind: 'poem' },
        { source: 'Ven.xml', slug: 'venus-and-adonis', title: 'Venus and Adonis', author: 'William Shakespeare', group: 'Poems', kind: 'poem' },
        { source: 'Luc.xml', slug: 'lucrece', title: 'Lucrece', author: 'William Shakespeare', group: 'Poems', kind: 'poem' },
        { source: 'PhT.xml', slug: 'the-phoenix-and-turtle', title: 'The Phoenix and Turtle', author: 'William Shakespeare', group: 'Poems', kind: 'poem' },
      ],
      /** [fixed] Where the converter reads the Folger XML and writes the JSON. */
      sourceDir: 'sources/folger/folger-xml',
      outDir: 'libraries/shakespeare',
      /** [safe] What one section is called: "Choose a scene". */
      sectionNoun: 'scene',
      /** [fixed] How the converter reads the source (scripts/convert-folger.ts). */
      format: 'folger-xml',
      parts: [],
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

    donne: {
      /** [safe] The library's name as shown. */
      title: 'Donne',
      /** [safe] The line under the library's name on the library page. */
      byline: 'John Donne, 1572–1631',
      /** [safe] What one section is called: "Poem 12", "Choose a poem". */
      sectionNoun: 'poem',
      /** [fixed] The public-domain edition: Grierson, The Poems of John Donne (Oxford, 1912), volume 1, as transcribed. */
      sourceDir: 'sources/gutenberg',
      outDir: 'libraries/donne',
      works: [
        {
          /** [fixed] How the converter reads the source (scripts/convert-poems.ts). */
          format: 'grierson',
          source: 'pg48688.txt',
          slug: 'poems',
          title: 'Poems',
          author: 'John Donne',
          /** [safe] The groups the poems are listed under, as Grierson names them. A poem's `part` is its place in this list, from 1. */
          parts: ['Songs and Sonets', 'Elegies', 'Satyres', 'Holy Sonnets', 'Divine Poems'],
          /**
           * [care] The selection, in reading order. `heading` is the poem's heading
           * exactly as the source prints it (underscores are its italics); `after`
           * narrows the search when a heading repeats ("Song.", the sonnets' numerals).
           * The slug is the poem's address and is kept in saved data, and a poem's
           * word ids come from its place in this list: add new poems at the end,
           * and never reorder, remove, or rename one once published.
           */
          poems: [
        { slug: 'the-good-morrow', title: 'The good-morrow', heading: '_The good-morrow._', part: 1 },
        { slug: 'goe-and-catche-a-falling-starre', title: 'Song: Goe, and catche a falling starre', heading: '_Song._', part: 1 },
        { slug: 'womans-constancy', title: 'Womans constancy', heading: '_Womans constancy._', part: 1 },
        { slug: 'the-sunne-rising', title: 'The Sunne Rising', heading: '_The Sunne Rising._', part: 1 },
        { slug: 'the-canonization', title: 'The Canonization', heading: '_The Canonization._', part: 1 },
        { slug: 'lovers-infinitenesse', title: 'Lovers infinitenesse', heading: '_Lovers infinitenesse._', part: 1 },
        { slug: 'sweetest-love-i-do-not-goe', title: 'Song: Sweetest love, I do not goe', heading: '_Song._', after: '_Lovers infinitenesse._', part: 1 },
        { slug: 'the-legacie', title: 'The Legacie', heading: '_The Legacie._', part: 1 },
        { slug: 'a-feaver', title: 'A Feaver', heading: '_A Feaver._', part: 1 },
        { slug: 'aire-and-angels', title: 'Aire and Angels', heading: '_Aire and Angels._', part: 1 },
        { slug: 'breake-of-day', title: 'Breake of day', heading: '_Breake of day._', part: 1 },
        { slug: 'the-anniversarie', title: 'The Anniversarie', heading: '_The Anniversarie._', part: 1 },
        { slug: 'twicknam-garden', title: 'Twicknam garden', heading: '_Twicknam garden._', part: 1 },
        { slug: 'the-dreame', title: 'The Dreame', heading: '_The Dreame._', part: 1 },
        { slug: 'a-valediction-of-weeping', title: 'A Valediction: of weeping', heading: '_A Valediction: of weeping._', part: 1 },
        { slug: 'loves-alchymie', title: 'Loves Alchymie', heading: '_Loves Alchymie._', part: 1 },
        { slug: 'the-flea', title: 'The Flea', heading: '_The Flea._', part: 1 },
        { slug: 'a-nocturnall-upon-s-lucies-day', title: 'A nocturnall upon S. Lucies day', heading: '_A nocturnall upon S._ Lucies _day,_', part: 1 },
        { slug: 'the-baite', title: 'The Baite', heading: '_The Baite._', part: 1 },
        { slug: 'the-apparition', title: 'The Apparition', heading: '_The Apparition._', part: 1 },
        { slug: 'the-broken-heart', title: 'The broken heart', heading: '_The broken heart._', part: 1 },
        { slug: 'a-valediction-forbidding-mourning', title: 'A Valediction: forbidding mourning', heading: '_A Valediction: forbidding mourning._', part: 1 },
        { slug: 'the-extasie', title: 'The Extasie', heading: '_The Extasie._', part: 1 },
        { slug: 'loves-deitie', title: 'Loves Deitie', heading: '_Loves Deitie._', part: 1 },
        { slug: 'the-funerall', title: 'The Funerall', heading: '_The Funerall._', part: 1 },
        { slug: 'the-blossome', title: 'The Blossome', heading: '_The Blossome._', part: 1 },
        { slug: 'the-relique', title: 'The Relique', heading: '_The Relique._', part: 1 },
        { slug: 'the-prohibition', title: 'The Prohibition', heading: '_The Prohibition._', part: 1 },
        { slug: 'the-expiration', title: 'The Expiration', heading: '_The Expiration._', part: 1 },
        { slug: 'a-lecture-upon-the-shadow', title: 'A Lecture upon the Shadow', heading: '_A Lecture upon the Shadow._', part: 1 },
        { slug: 'his-picture', title: 'Elegie V: His Picture', heading: 'ELEGIE V.', part: 2 },
        { slug: 'the-autumnall', title: 'Elegie IX: The Autumnall', heading: 'ELEGIE IX.', part: 2 },
        { slug: 'going-to-bed', title: 'Elegie XIX: Going to Bed', heading: '_Going to Bed._', part: 2 },
        { slug: 'satyre-iii', title: 'Satyre III', heading: '_Satyre III._', part: 3 },
        { slug: 'thou-hast-made-me', title: 'Holy Sonnet I: Thou hast made me', heading: 'I.', after: '_Holy Sonnets._', part: 4 },
        { slug: 'as-due-by-many-titles', title: 'Holy Sonnet II: As due by many titles', heading: 'II.', after: '_Holy Sonnets._', part: 4 },
        { slug: 'o-might-those-sighes', title: 'Holy Sonnet III: O might those sighes and teares', heading: 'III.', after: '_Holy Sonnets._', part: 4 },
        { slug: 'oh-my-blacke-soule', title: 'Holy Sonnet IV: Oh my blacke Soule', heading: 'IV.', after: '_Holy Sonnets._', part: 4 },
        { slug: 'i-am-a-little-world', title: 'Holy Sonnet V: I am a little world', heading: 'V.', after: '_Holy Sonnets._', part: 4 },
        { slug: 'this-is-my-playes-last-scene', title: 'Holy Sonnet VI: This is my playes last scene', heading: 'VI.', after: '_Holy Sonnets._', part: 4 },
        { slug: 'at-the-round-earths-imagind-corners', title: 'Holy Sonnet VII: At the round earths imagin\'d corners', heading: 'VII.', after: '_Holy Sonnets._', part: 4 },
        { slug: 'if-faithfull-soules', title: 'Holy Sonnet VIII: If faithfull soules', heading: 'VIII.', after: '_Holy Sonnets._', part: 4 },
        { slug: 'if-poysonous-mineralls', title: 'Holy Sonnet IX: If poysonous mineralls', heading: 'IX.', after: '_Holy Sonnets._', part: 4 },
        { slug: 'death-be-not-proud', title: 'Holy Sonnet X: Death be not proud', heading: 'X.', after: '_Holy Sonnets._', part: 4 },
        { slug: 'spit-in-my-face', title: 'Holy Sonnet XI: Spit in my face', heading: 'XI.', after: '_Holy Sonnets._', part: 4 },
        { slug: 'why-are-wee-by-all-creatures', title: 'Holy Sonnet XII: Why are wee by all creatures', heading: 'XII.', after: '_Holy Sonnets._', part: 4 },
        { slug: 'what-if-this-present', title: 'Holy Sonnet XIII: What if this present', heading: 'XIII.', after: '_Holy Sonnets._', part: 4 },
        { slug: 'batter-my-heart', title: 'Holy Sonnet XIV: Batter my heart', heading: 'XIV.', after: '_Holy Sonnets._', part: 4 },
        { slug: 'wilt-thou-love-god', title: 'Holy Sonnet XV: Wilt thou love God', heading: 'XV.', after: '_Holy Sonnets._', part: 4 },
        { slug: 'father-part-of-his-double-interest', title: 'Holy Sonnet XVI: Father, part of his double interest', heading: 'XVI.', after: '_Holy Sonnets._', part: 4 },
        { slug: 'since-she-whom-i-lovd', title: 'Holy Sonnet XVII: Since she whom I lov\'d', heading: 'XVII.', after: '_Holy Sonnets._', part: 4 },
        { slug: 'show-me-deare-christ', title: 'Holy Sonnet XVIII: Show me deare Christ', heading: 'XVIII.', after: '_Holy Sonnets._', part: 4 },
        { slug: 'oh-to-vex-me', title: 'Holy Sonnet XIX: Oh, to vex me', heading: 'XIX.', after: '_Holy Sonnets._', part: 4 },
        { slug: 'goodfriday-1613-riding-westward', title: 'Goodfriday, 1613. Riding Westward', heading: '_Goodfriday_, 1613. _Riding Westward._', part: 5 },
        { slug: 'a-hymne-to-christ', title: 'A Hymne to Christ, at the Authors last going into Germany', heading: '_A Hymne to Christ, at the Authors last going into Germany._', part: 5 },
        { slug: 'hymne-to-god-my-god', title: 'Hymne to God my God, in my sicknesse', heading: '_Hymne to God my God, in my sicknesse._', part: 5 },
        { slug: 'a-hymne-to-god-the-father', title: 'A Hymne to God the Father', heading: '_A Hymne to God the Father:_', part: 5 },
          ],
        },
      ],
      license: 'Public domain',
      licenseUrl: 'https://creativecommons.org/publicdomain/mark/1.0/',
      /** [care] Shown with the text. Keep the edition named. */
      credit: 'Donne’s poems as edited by Herbert J. C. Grierson, The Poems of John Donne (Oxford, 1912), in its original spelling. Converted for Utenat; the words and punctuation are not altered.',
    },

    milton: {
      /** [safe] The library's name as shown. */
      title: 'Milton',
      /** [safe] The line under the library's name on the library page. */
      byline: 'John Milton, 1608–1674',
      /** [safe] What one section is called. */
      sectionNoun: 'book',
      /** [fixed] The public-domain text: the 1674 second edition in modern spelling, as transcribed. */
      sourceDir: 'sources/gutenberg',
      outDir: 'libraries/milton',
      works: [
        {
          /** [fixed] How the converter reads the source (scripts/convert-poems.ts). */
          format: 'paradise-lost',
          source: 'pg26.txt',
          parts: [],
          slug: 'paradise-lost',
          title: 'Paradise Lost',
          author: 'John Milton',
          /** [fixed] Lines per book in the 1674 text; the conversion fails on any other count. */
          expectLines: [798, 1055, 742, 1015, 907, 912, 640, 653, 1189, 1104, 901, 649],
          /**
           * [care] Lines removed from the source, each with the exact text and why.
           * The conversion fails if the text is not where a removal says.
           */
          removals: [
            {
              section: 3,
              line: 35,
              text: 'Thy sovran command, that Man should find grace;',
              why: 'A transcription error: the line belongs about 110 lines later (after “O Father, gracious was that word which clos’d”), and is repeated here between “So were I equall’d with them in renown,” and “Blind Thamyris, and blind Maeonides,”. Without it Book III has its 742 lines; Wikisource’s copy of the same transcription has the same extra line.',
            },
          ],
          /**
           * [care] The prose Argument printed before each book (1674), from an 1890 reprint
           * transcribed on Wikisource. Shown before the book's first line; never spoken,
           * prompted, or counted. Fixes correct the transcription's misreadings, each with
           * the exact text it replaces; the conversion fails if that text is not there
           * exactly once.
           */
          arguments: {
            file: 'sources/wikisource/paradise-lost-1890-arguments.txt',
            fixes: [
              { section: 4, from: 'less the Evil Spirit', to: 'lest the Evil Spirit', why: 'Misread: “lest”.' },
              { section: 9, from: 'returns as a midst by night', to: 'returns as a mist by night', why: 'Misread: “mist”.' },
              { section: 9, from: 'enters unto the Serpent', to: 'enters into the Serpent', why: 'Misread: “into”.' },
              { section: 10, from: 'Man\'s transgression know,', to: 'Man\'s transgression known,', why: 'Misread: “known”.' },
              { section: 10, from: 'God fortels', to: 'God foretells', why: 'Misread: “foretells”.' },
              { section: 12, from: 'comes by decrees to explain', to: 'comes by degrees to explain', why: 'Misread: “degrees”.' },
            ],
          },
        },
      ],
      license: 'Public domain',
      licenseUrl: 'https://creativecommons.org/publicdomain/mark/1.0/',
      /** [care] Shown with the text. Say what was changed, if anything ever is. */
      credit: 'Paradise Lost in the twelve-book text of 1674, in modern spelling. Converted for Utenat; the words and punctuation are not altered, except one line repeated by mistake in Book III, removed.',
    },

    blake: {
      /** [safe] The library's name as shown. */
      title: 'Blake',
      /** [safe] The line under the library's name on the library page. */
      byline: 'William Blake, 1757–1827',
      /** [safe] What one section is called. */
      sectionNoun: 'poem',
      sourceDir: 'sources/wikisource',
      outDir: 'libraries/blake',
      works: [
        {
          /** [fixed] How the converter reads the source (scripts/convert-poems.ts). */
          format: 'copy-z',
          /** [fixed] Copy Z (1826), Blake's own illuminated copy, Library of Congress, as transcribed on Wikisource. */
          source: 'blake-songs-copy-z.json',
          slug: 'songs',
          title: 'Songs of Innocence and of Experience',
          author: 'William Blake',
          parts: ['Songs of Innocence', 'Songs of Experience'],
          /**
           * [care] The poems, in the order of the plates. `heading` is the plate's
           * heading reduced to lower-case letters and spaces; repeated headings
           * ("Introduction", "Holy Thursday") are matched in order. The slug is the
           * poem's address and is kept in saved data: never rename one once published.
           */
          poems: [
            { slug: 'introduction-innocence', title: 'Introduction', heading: 'introduction', part: 1 },
            { slug: 'the-shepherd', title: 'The Shepherd', heading: 'the shepherd', part: 1 },
            { slug: 'the-ecchoing-green', title: 'The Ecchoing Green', heading: 'the ecchoing green', part: 1 },
            { slug: 'the-lamb', title: 'The Lamb', heading: 'the lamb', part: 1 },
            { slug: 'the-little-black-boy', title: 'The Little Black Boy', heading: 'the little black boy', part: 1 },
            { slug: 'the-blossom', title: 'The Blossom', heading: 'the blossom', part: 1 },
            { slug: 'the-chimney-sweeper-innocence', title: 'The Chimney Sweeper', heading: 'the chimney sweeper', part: 1 },
            { slug: 'the-little-boy-lost', title: 'The Little Boy Lost', heading: 'the little boy lost', part: 1 },
            { slug: 'the-little-boy-found', title: 'The Little Boy Found', heading: 'the little boy found', part: 1 },
            { slug: 'laughing-song', title: 'Laughing Song', heading: 'laughing song', part: 1 },
            { slug: 'a-cradle-song', title: 'A Cradle Song', heading: 'a cradle song', part: 1 },
            { slug: 'the-divine-image', title: 'The Divine Image', heading: 'the divine image', part: 1 },
            { slug: 'holy-thursday-innocence', title: 'Holy Thursday', heading: 'holy thursday', part: 1 },
            { slug: 'night', title: 'Night', heading: 'night', part: 1 },
            { slug: 'spring', title: 'Spring', heading: 'spring', part: 1 },
            { slug: 'nurses-song-innocence', title: 'Nurse\'s Song', heading: 'nurses song', part: 1 },
            { slug: 'infant-joy', title: 'Infant Joy', heading: 'infant joy', part: 1 },
            { slug: 'a-dream', title: 'A Dream', heading: 'a dream', part: 1 },
            { slug: 'on-anothers-sorrow', title: 'On Another\'s Sorrow', heading: 'on anothers sorrow', part: 1 },
            { slug: 'introduction-experience', title: 'Introduction', heading: 'introduction', part: 2 },
            { slug: 'earths-answer', title: 'Earth\'s Answer', heading: 'earths answer', part: 2 },
            { slug: 'the-clod-and-the-pebble', title: 'The Clod & the Pebble', heading: 'the clod the pebble', part: 2 },
            { slug: 'holy-thursday-experience', title: 'Holy Thursday', heading: 'holy thursday', part: 2 },
            { slug: 'the-little-girl-lost', title: 'The Little Girl Lost', heading: 'the little girl lost', part: 2 },
            { slug: 'the-little-girl-found', title: 'The Little Girl Found', heading: 'the little girl found', part: 2 },
            { slug: 'the-chimney-sweeper-experience', title: 'The Chimney Sweeper', heading: 'the chimney sweeper', part: 2 },
            { slug: 'nurses-song-experience', title: 'Nurses Song', heading: 'nurses song', part: 2 },
            { slug: 'the-sick-rose', title: 'The Sick Rose', heading: 'the sick rose', part: 2 },
            { slug: 'the-fly', title: 'The Fly', heading: 'the fly', part: 2 },
            { slug: 'the-angel', title: 'The Angel', heading: 'the angel', part: 2 },
            { slug: 'the-tyger', title: 'The Tyger', heading: 'the tyger', part: 2 },
            { slug: 'my-pretty-rose-tree', title: 'My Pretty Rose Tree', heading: 'my pretty rose tree', part: 2 },
            { slug: 'ah-sun-flower', title: 'Ah! Sun-flower', heading: 'ah sun flower', part: 2 },
            { slug: 'the-lilly', title: 'The Lilly', heading: 'the lilly', part: 2 },
            { slug: 'the-garden-of-love', title: 'The Garden of Love', heading: 'the garden of love', part: 2 },
            { slug: 'the-little-vagabond', title: 'The Little Vagabond', heading: 'the little vagabond', part: 2 },
            { slug: 'london', title: 'London', heading: 'london', part: 2 },
            { slug: 'the-human-abstract', title: 'The Human Abstract', heading: 'the human abstract', part: 2 },
            { slug: 'infant-sorrow', title: 'Infant Sorrow', heading: 'infant sorrow', part: 2 },
            { slug: 'a-poison-tree', title: 'A Poison Tree', heading: 'a poison tree', part: 2 },
            { slug: 'a-little-boy-lost', title: 'A Little Boy Lost', heading: 'a little boy lost', part: 2 },
            { slug: 'a-little-girl-lost', title: 'A Little Girl Lost', heading: 'a little girl lost', part: 2 },
            { slug: 'to-tirzah', title: 'To Tirzah', heading: 'to tirzah', part: 2 },
            { slug: 'the-school-boy', title: 'The School Boy', heading: 'the school boy', part: 2 },
            { slug: 'the-voice-of-the-ancient-bard', title: 'The Voice of the Ancient Bard', heading: 'the voice of the ancient bard', part: 2 },
          ],
        },
        {
          /** [fixed] Single poems, each kept as plain text with its provenance in the file. */
          format: 'plain',
          source: 'blake-auguries-of-innocence.txt',
          slug: 'poems',
          title: 'Auguries of Innocence, and Jerusalem',
          author: 'William Blake',
          parts: ['From the Pickering Manuscript', 'From Milton: a Poem'],
          poems: [
            { slug: 'auguries-of-innocence', title: 'Auguries of Innocence', file: 'blake-auguries-of-innocence.txt', part: 1 },
            { slug: 'and-did-those-feet', title: 'And did those feet in ancient time', file: 'blake-milton-preface-1907.txt', part: 2 },
          ],
        },
      ],
      license: 'Public domain',
      licenseUrl: 'https://creativecommons.org/publicdomain/mark/1.0/',
      /** [care] Shown with the text. Keep the sources named. */
      credit: 'Blake’s Songs from Copy Z (1826, Library of Congress), his own illuminated copy, in his spelling and punctuation; Auguries of Innocence from his fair copy, the Pickering Manuscript; Jerusalem from the Preface to Milton (ed. Maclagan and Russell, 1907). Transcriptions from Wikisource. Converted for Utenat; the words and punctuation are not altered.',
    },

    whitman: {
      /** [safe] The library's name as shown. */
      title: 'Whitman',
      /** [safe] The line under the library's name on the library page. */
      byline: 'Walt Whitman, 1819–1892',
      /** [safe] What one section is called. */
      sectionNoun: 'poem',
      /** [fixed] Free verse: no stress marks or meter (scripts/scansion.ts). */
      unmetered: true,
      sourceDir: 'sources/gutenberg',
      outDir: 'libraries/whitman',
      works: [
        {
          format: 'whitman',
          source: 'pg1322.txt',
          slug: 'leaves-of-grass',
          title: 'Leaves of Grass: selected poems',
          author: 'Walt Whitman',
          parts: [''],
          /**
           * [care] Where the transcription misreads or drops words, against Wikisource's
           * Leaves of Grass (1882), checked 2026-11-28: replace words in one line, drop a line
           * that edition does not have, or join a line to the one before. The conversion fails
           * if a fix does not match exactly once.
           */
          fixes: [
            { slug: 'song-of-myself', from: 'wicked just same as', to: 'wicked just the same as' },
            { slug: 'song-of-myself', from: 'translate into new tongue', to: 'translate into a new tongue' },
            { slug: 'song-of-myself', from: 'your crooked fingers', to: 'your crooked inviting fingers' },
            { slug: 'song-of-myself', from: 'the antipedal side', to: 'the antipodal side' },
            { slug: 'song-of-myself', from: 'is not such wonder', to: 'is not such a wonder' },
            { slug: 'song-of-myself', from: 'hosing rows', to: 'hoeing rows' },
            { slug: 'song-of-myself', from: 'paddle-shaped tall;', to: 'paddle-shaped tail;' },
            { slug: 'song-of-myself', from: 'the surrounding enemies,', to: 'the surrounding enemy’s,' },
            { slug: 'song-of-myself', from: 'talk like man leaving', to: 'talk like a man leaving' },
            { slug: 'song-of-myself', from: 'not single one can it fall.', to: 'not a single one can it fail.' },
            { slug: 'song-of-myself', from: 'It cannot fall the young man', to: 'It cannot fail the young man' },
            { slug: 'song-of-myself', from: 'not avail the long run', to: 'not avail in the long run' },
            { slug: 'song-of-myself', from: 'motion of waves key', to: 'motion of waves a key' },
            { slug: 'i-sing-the-body-electric', from: 'to and from the heave', to: 'to and fro in the heave' },
            { slug: 'i-sing-the-body-electric', from: 'young fellow hosing corn', to: 'young fellow hoeing corn' },
            { slug: 'i-sing-the-body-electric', from: 'This man was a wonderful vigor', to: 'This man was of wonderful vigor' },
            { slug: 'i-sing-the-body-electric', from: 'delirious nice,', to: 'delirious juice,' },
            { slug: 'i-sing-the-body-electric', from: 'woman’s, child, youth’s', to: 'woman’s, child’s, youth’s' },
            { slug: 'song-of-the-open-road', from: 'timber-lined side!', to: 'timber-lined sides!' },
            { slug: 'song-of-the-open-road', from: 'can repeat over to men', to: 'I can repeat over to men' },
            { slug: 'crossing-brooklyn-ferry', from: 'nighest name as approach', to: 'nighest name as I approach' },
            { slug: 'out-of-the-cradle', from: 'give me the clue!', to: 'give me the clew!' },
            { slug: 'the-wound-dresser', from: 'through and through examine', to: 'through and through I examine' },
            { slug: 'lilacs', from: 'high-spread shy are', to: 'high-spread sky are' },
            { slug: 'passage-to-india', from: 'Empress Engenie’s', to: 'Empress Eugenie’s' },
            { slug: 'song-of-myself', drop: 'Thruster holding me tight and that I hold tight!' },
            { slug: 'song-of-myself', drop: 'We hurt each other as the bridegroom and the bride hurt each other.' },
            { slug: 'out-of-the-cradle', join: 'them,' },
            { slug: 'so-long', join: 'promulging,' },
          ],
          /** [care] `heading` is the poem's heading as the source prints it. Add at the end; never rename a slug. */
          poems: [
            { slug: 'ones-self-i-sing', title: 'One’s-Self I Sing', heading: 'One’s-Self I Sing', part: 1 },
            { slug: 'song-of-myself', title: 'Song of Myself', heading: 'Song of Myself', part: 1 },
            { slug: 'i-sing-the-body-electric', title: 'I Sing the Body Electric', heading: 'I Sing the Body Electric', part: 1 },
            { slug: 'i-hear-america-singing', title: 'I Hear America Singing', heading: 'I Hear America Singing', part: 1 },
            { slug: 'song-of-the-open-road', title: 'Song of the Open Road', heading: 'Song of the Open Road', part: 1 },
            { slug: 'crossing-brooklyn-ferry', title: 'Crossing Brooklyn Ferry', heading: 'Crossing Brooklyn Ferry', part: 1 },
            { slug: 'out-of-the-cradle', title: 'Out of the Cradle Endlessly Rocking', heading: 'Out of the Cradle Endlessly Rocking', part: 1 },
            { slug: 'as-i-ebbd', title: 'As I Ebb’d with the Ocean of Life', heading: 'As I Ebb’d with the Ocean of Life', part: 1 },
            { slug: 'learnd-astronomer', title: 'When I Heard the Learn’d Astronomer', heading: 'When I Heard the Learn’d Astronomer', part: 1 },
            { slug: 'beat-beat-drums', title: 'Beat! Beat! Drums!', heading: 'Beat! Beat! Drums!', part: 1 },
            { slug: 'cavalry-crossing-a-ford', title: 'Cavalry Crossing a Ford', heading: 'Cavalry Crossing a Ford', part: 1 },
            { slug: 'the-wound-dresser', title: 'The Wound-Dresser', heading: 'The Wound-Dresser', part: 1 },
            { slug: 'lilacs', title: 'When Lilacs Last in the Dooryard Bloom’d', heading: 'When Lilacs Last in the Dooryard Bloom’d', part: 1 },
            { slug: 'o-captain', title: 'O Captain! My Captain!', heading: 'O Captain! My Captain!', part: 1, indented: true },
            { slug: 'passage-to-india', title: 'Passage to India', heading: 'Passage to India', part: 1 },
            { slug: 'noiseless-patient-spider', title: 'A Noiseless Patient Spider', heading: 'A Noiseless Patient Spider', part: 1 },
            { slug: 'so-long', title: 'So Long!', heading: 'So Long!', part: 1 },
          ],
        },
      ],
      license: 'Public domain',
      licenseUrl: 'https://www.gutenberg.org/ebooks/1322',
      credit: 'Walt Whitman, Leaves of Grass, from the Project Gutenberg transcription (eBook #1322).',
    },

    eliot: {
      /** [safe] The library's name as shown. */
      title: 'Eliot',
      /** [safe] The line under the library's name on the library page. */
      byline: 'T. S. Eliot, 1888–1965',
      /** [safe] What one section is called. */
      sectionNoun: 'part',
      /** [fixed] Largely irregular and free verse: no stress marks or meter (scripts/scansion.ts). */
      unmetered: true,
      sourceDir: 'sources/eliot',
      outDir: 'libraries/eliot',
      works: [{ format: 'waste-land', source: 'pg1321.txt', slug: 'the-waste-land', title: 'The Waste Land', author: 'T. S. Eliot', parts: [''] }],
      license: 'Public domain in the United States',
      licenseUrl: 'https://www.gutenberg.org/ebooks/1321',
      /** [care] The notice was a condition of adding it (2026-11-28). To take it off the site: librariesOff, above. */
      credit: 'T. S. Eliot, The Waste Land (1922), from the Project Gutenberg transcription (eBook #1321). In the public domain in the United States; still under copyright in other countries, including the United Kingdom and the European Union. If you are not in the United States, check your country’s law before you read or copy it.',
    },

    'king-james': {
      /** [safe] The library's name as shown. */
      title: 'King James Bible',
      /** [safe] The line under the library's name on the library page. */
      byline: 'The standardized text of 1769',
      /** [safe] What one section is called. */
      sectionNoun: 'chapter',
      /** [fixed] Prose: no stress marks are made for it (scripts/scansion.ts). */
      prose: true,
      /** [safe] List the works in columns on the library page. */
      compact: true,
      sourceDir: 'sources/ebible',
      outDir: 'libraries/king-james',
      /**
       * [care] One work per book, one section per chapter, one line per verse. A slug is the
       * book's address and is kept in saved data: never rename one. `expect` is the number
       * of chapters and verses; the conversion fails if the source differs.
       */
      works: [
        { format: 'usfm', source: 'GEN.usfm', slug: 'genesis', title: 'Genesis', author: 'King James Version', parts: [''], expect: [50, 1533], group: 'Old Testament' },
        { format: 'usfm', source: 'EXO.usfm', slug: 'exodus', title: 'Exodus', author: 'King James Version', parts: [''], expect: [40, 1213], group: 'Old Testament' },
        { format: 'usfm', source: 'LEV.usfm', slug: 'leviticus', title: 'Leviticus', author: 'King James Version', parts: [''], expect: [27, 859], group: 'Old Testament' },
        { format: 'usfm', source: 'NUM.usfm', slug: 'numbers', title: 'Numbers', author: 'King James Version', parts: [''], expect: [36, 1288], group: 'Old Testament' },
        { format: 'usfm', source: 'DEU.usfm', slug: 'deuteronomy', title: 'Deuteronomy', author: 'King James Version', parts: [''], expect: [34, 959], group: 'Old Testament' },
        { format: 'usfm', source: 'JOS.usfm', slug: 'joshua', title: 'Joshua', author: 'King James Version', parts: [''], expect: [24, 658], group: 'Old Testament' },
        { format: 'usfm', source: 'JDG.usfm', slug: 'judges', title: 'Judges', author: 'King James Version', parts: [''], expect: [21, 618], group: 'Old Testament' },
        { format: 'usfm', source: 'RUT.usfm', slug: 'ruth', title: 'Ruth', author: 'King James Version', parts: [''], expect: [4, 85], group: 'Old Testament' },
        { format: 'usfm', source: '1SA.usfm', slug: '1-samuel', title: '1 Samuel', author: 'King James Version', parts: [''], expect: [31, 810], group: 'Old Testament' },
        { format: 'usfm', source: '2SA.usfm', slug: '2-samuel', title: '2 Samuel', author: 'King James Version', parts: [''], expect: [24, 695], group: 'Old Testament' },
        { format: 'usfm', source: '1KI.usfm', slug: '1-kings', title: '1 Kings', author: 'King James Version', parts: [''], expect: [22, 816], group: 'Old Testament' },
        { format: 'usfm', source: '2KI.usfm', slug: '2-kings', title: '2 Kings', author: 'King James Version', parts: [''], expect: [25, 719], group: 'Old Testament' },
        { format: 'usfm', source: '1CH.usfm', slug: '1-chronicles', title: '1 Chronicles', author: 'King James Version', parts: [''], expect: [29, 942], group: 'Old Testament' },
        { format: 'usfm', source: '2CH.usfm', slug: '2-chronicles', title: '2 Chronicles', author: 'King James Version', parts: [''], expect: [36, 822], group: 'Old Testament' },
        { format: 'usfm', source: 'EZR.usfm', slug: 'ezra', title: 'Ezra', author: 'King James Version', parts: [''], expect: [10, 280], group: 'Old Testament' },
        { format: 'usfm', source: 'NEH.usfm', slug: 'nehemiah', title: 'Nehemiah', author: 'King James Version', parts: [''], expect: [13, 406], group: 'Old Testament' },
        { format: 'usfm', source: 'EST.usfm', slug: 'esther', title: 'Esther', author: 'King James Version', parts: [''], expect: [10, 167], group: 'Old Testament' },
        { format: 'usfm', source: 'JOB.usfm', slug: 'job', title: 'Job', author: 'King James Version', parts: [''], expect: [42, 1070], group: 'Old Testament' },
        { format: 'usfm', source: 'PSA.usfm', slug: 'psalms', title: 'Psalms', author: 'King James Version', parts: [''], expect: [150, 2461], group: 'Old Testament' },
        { format: 'usfm', source: 'PRO.usfm', slug: 'proverbs', title: 'Proverbs', author: 'King James Version', parts: [''], expect: [31, 915], group: 'Old Testament' },
        { format: 'usfm', source: 'ECC.usfm', slug: 'ecclesiastes', title: 'Ecclesiastes', author: 'King James Version', parts: [''], expect: [12, 222], group: 'Old Testament' },
        { format: 'usfm', source: 'SNG.usfm', slug: 'song-of-solomon', title: 'Song of Solomon', author: 'King James Version', parts: [''], expect: [8, 117], group: 'Old Testament' },
        { format: 'usfm', source: 'ISA.usfm', slug: 'isaiah', title: 'Isaiah', author: 'King James Version', parts: [''], expect: [66, 1292], group: 'Old Testament' },
        { format: 'usfm', source: 'JER.usfm', slug: 'jeremiah', title: 'Jeremiah', author: 'King James Version', parts: [''], expect: [52, 1364], group: 'Old Testament' },
        { format: 'usfm', source: 'LAM.usfm', slug: 'lamentations', title: 'Lamentations', author: 'King James Version', parts: [''], expect: [5, 154], group: 'Old Testament' },
        { format: 'usfm', source: 'EZK.usfm', slug: 'ezekiel', title: 'Ezekiel', author: 'King James Version', parts: [''], expect: [48, 1273], group: 'Old Testament' },
        { format: 'usfm', source: 'DAN.usfm', slug: 'daniel', title: 'Daniel', author: 'King James Version', parts: [''], expect: [12, 357], group: 'Old Testament' },
        { format: 'usfm', source: 'HOS.usfm', slug: 'hosea', title: 'Hosea', author: 'King James Version', parts: [''], expect: [14, 197], group: 'Old Testament' },
        { format: 'usfm', source: 'JOL.usfm', slug: 'joel', title: 'Joel', author: 'King James Version', parts: [''], expect: [3, 73], group: 'Old Testament' },
        { format: 'usfm', source: 'AMO.usfm', slug: 'amos', title: 'Amos', author: 'King James Version', parts: [''], expect: [9, 146], group: 'Old Testament' },
        { format: 'usfm', source: 'OBA.usfm', slug: 'obadiah', title: 'Obadiah', author: 'King James Version', parts: [''], expect: [1, 21], group: 'Old Testament' },
        { format: 'usfm', source: 'JON.usfm', slug: 'jonah', title: 'Jonah', author: 'King James Version', parts: [''], expect: [4, 48], group: 'Old Testament' },
        { format: 'usfm', source: 'MIC.usfm', slug: 'micah', title: 'Micah', author: 'King James Version', parts: [''], expect: [7, 105], group: 'Old Testament' },
        { format: 'usfm', source: 'NAM.usfm', slug: 'nahum', title: 'Nahum', author: 'King James Version', parts: [''], expect: [3, 47], group: 'Old Testament' },
        { format: 'usfm', source: 'HAB.usfm', slug: 'habakkuk', title: 'Habakkuk', author: 'King James Version', parts: [''], expect: [3, 56], group: 'Old Testament' },
        { format: 'usfm', source: 'ZEP.usfm', slug: 'zephaniah', title: 'Zephaniah', author: 'King James Version', parts: [''], expect: [3, 53], group: 'Old Testament' },
        { format: 'usfm', source: 'HAG.usfm', slug: 'haggai', title: 'Haggai', author: 'King James Version', parts: [''], expect: [2, 38], group: 'Old Testament' },
        { format: 'usfm', source: 'ZEC.usfm', slug: 'zechariah', title: 'Zechariah', author: 'King James Version', parts: [''], expect: [14, 211], group: 'Old Testament' },
        { format: 'usfm', source: 'MAL.usfm', slug: 'malachi', title: 'Malachi', author: 'King James Version', parts: [''], expect: [4, 55], group: 'Old Testament' },
        { format: 'usfm', source: 'MAT.usfm', slug: 'matthew', title: 'Matthew', author: 'King James Version', parts: [''], expect: [28, 1071], group: 'New Testament' },
        { format: 'usfm', source: 'MRK.usfm', slug: 'mark', title: 'Mark', author: 'King James Version', parts: [''], expect: [16, 678], group: 'New Testament' },
        { format: 'usfm', source: 'LUK.usfm', slug: 'luke', title: 'Luke', author: 'King James Version', parts: [''], expect: [24, 1151], group: 'New Testament' },
        { format: 'usfm', source: 'JHN.usfm', slug: 'john', title: 'John', author: 'King James Version', parts: [''], expect: [21, 879], group: 'New Testament' },
        { format: 'usfm', source: 'ACT.usfm', slug: 'acts', title: 'Acts', author: 'King James Version', parts: [''], expect: [28, 1007], group: 'New Testament' },
        { format: 'usfm', source: 'ROM.usfm', slug: 'romans', title: 'Romans', author: 'King James Version', parts: [''], expect: [16, 433], group: 'New Testament' },
        { format: 'usfm', source: '1CO.usfm', slug: '1-corinthians', title: '1 Corinthians', author: 'King James Version', parts: [''], expect: [16, 437], group: 'New Testament' },
        { format: 'usfm', source: '2CO.usfm', slug: '2-corinthians', title: '2 Corinthians', author: 'King James Version', parts: [''], expect: [13, 257], group: 'New Testament' },
        { format: 'usfm', source: 'GAL.usfm', slug: 'galatians', title: 'Galatians', author: 'King James Version', parts: [''], expect: [6, 149], group: 'New Testament' },
        { format: 'usfm', source: 'EPH.usfm', slug: 'ephesians', title: 'Ephesians', author: 'King James Version', parts: [''], expect: [6, 155], group: 'New Testament' },
        { format: 'usfm', source: 'PHP.usfm', slug: 'philippians', title: 'Philippians', author: 'King James Version', parts: [''], expect: [4, 104], group: 'New Testament' },
        { format: 'usfm', source: 'COL.usfm', slug: 'colossians', title: 'Colossians', author: 'King James Version', parts: [''], expect: [4, 95], group: 'New Testament' },
        { format: 'usfm', source: '1TH.usfm', slug: '1-thessalonians', title: '1 Thessalonians', author: 'King James Version', parts: [''], expect: [5, 89], group: 'New Testament' },
        { format: 'usfm', source: '2TH.usfm', slug: '2-thessalonians', title: '2 Thessalonians', author: 'King James Version', parts: [''], expect: [3, 47], group: 'New Testament' },
        { format: 'usfm', source: '1TI.usfm', slug: '1-timothy', title: '1 Timothy', author: 'King James Version', parts: [''], expect: [6, 113], group: 'New Testament' },
        { format: 'usfm', source: '2TI.usfm', slug: '2-timothy', title: '2 Timothy', author: 'King James Version', parts: [''], expect: [4, 83], group: 'New Testament' },
        { format: 'usfm', source: 'TIT.usfm', slug: 'titus', title: 'Titus', author: 'King James Version', parts: [''], expect: [3, 46], group: 'New Testament' },
        { format: 'usfm', source: 'PHM.usfm', slug: 'philemon', title: 'Philemon', author: 'King James Version', parts: [''], expect: [1, 25], group: 'New Testament' },
        { format: 'usfm', source: 'HEB.usfm', slug: 'hebrews', title: 'Hebrews', author: 'King James Version', parts: [''], expect: [13, 303], group: 'New Testament' },
        { format: 'usfm', source: 'JAS.usfm', slug: 'james', title: 'James', author: 'King James Version', parts: [''], expect: [5, 108], group: 'New Testament' },
        { format: 'usfm', source: '1PE.usfm', slug: '1-peter', title: '1 Peter', author: 'King James Version', parts: [''], expect: [5, 105], group: 'New Testament' },
        { format: 'usfm', source: '2PE.usfm', slug: '2-peter', title: '2 Peter', author: 'King James Version', parts: [''], expect: [3, 61], group: 'New Testament' },
        { format: 'usfm', source: '1JN.usfm', slug: '1-john', title: '1 John', author: 'King James Version', parts: [''], expect: [5, 105], group: 'New Testament' },
        { format: 'usfm', source: '2JN.usfm', slug: '2-john', title: '2 John', author: 'King James Version', parts: [''], expect: [1, 13], group: 'New Testament' },
        { format: 'usfm', source: '3JN.usfm', slug: '3-john', title: '3 John', author: 'King James Version', parts: [''], expect: [1, 14], group: 'New Testament' },
        { format: 'usfm', source: 'JUD.usfm', slug: 'jude', title: 'Jude', author: 'King James Version', parts: [''], expect: [1, 25], group: 'New Testament' },
        { format: 'usfm', source: 'REV.usfm', slug: 'revelation', title: 'Revelation', author: 'King James Version', parts: [''], expect: [22, 404], group: 'New Testament' },
      ],
      license: 'Public domain',
      licenseUrl: 'https://ebible.org/eng-kjv2006/copyright.htm',
      /** [care] The notice about the United Kingdom was decided on 2026-11-28: keep it. */
      credit: 'King James Version, the standardized text of 1769, from eBible.org. In the United Kingdom, letters patent from the Crown restrict printing it.',
    },
  },

  // ---------------------------------------------------------------------------------
  // Modern meaning: what a selected passage means in plain present-day English, asked
  // live, from the reader's own browser, of the AI provider the reader chooses, with the
  // reader's own API key (entered on /settings, kept only in that browser, never in a
  // backup). Utenat holds no key and pays for nothing: every query is billed to the
  // reader's own account with the provider.
  // ---------------------------------------------------------------------------------
  meaning: {
    /**
     * [safe] The providers a reader can choose on /settings, and each one's models with
     * standard prices per million tokens [input, output]. The default model is always
     * the cheapest listed (by input plus output price), whatever the order here.
     * Prices from the providers' pages, November 2026: Anthropic,
     * https://platform.claude.com/docs/en/about-claude/pricing; OpenAI,
     * https://developers.openai.com/api/docs/pricing. Check them before relying on them.
     * [fixed] `api` is the host the browser calls; it must also be in
     * headers.contentSecurityPolicy's connect-src.
     */
    providers: {
      anthropic: {
        name: 'Anthropic',
        api: 'https://api.anthropic.com',
        keyUrl: 'https://platform.claude.com/settings/keys',
        billingUrl: 'https://platform.claude.com/settings/billing',
        limitsUrl: 'https://platform.claude.com/settings/limits',
        keyHint: 'sk-ant-…',
        models: [
          { id: 'claude-haiku-5-5', name: 'Claude Haiku 5.5', price: [0.10, 0.50] },
          { id: 'claude-sonnet-5-5', name: 'Claude Sonnet 5.5', price: [2, 10] },
          { id: 'claude-opus-5-5', name: 'Claude Opus 5.5', price: [4, 20] },
        ],
      },
      openai: {
        name: 'OpenAI',
        api: 'https://api.openai.com',
        keyUrl: 'https://platform.openai.com/api-keys',
        billingUrl: 'https://platform.openai.com/settings/organization/billing/overview',
        limitsUrl: 'https://platform.openai.com/settings/organization/limits',
        keyHint: 'sk-…',
        models: [
          { id: 'gpt-5-nano', name: 'GPT-5 nano', price: [0.05, 0.40] },
          { id: 'gpt-6-luna', name: 'GPT-6 Luna', price: [0.10, 0.50] },
          { id: 'gpt-6.1-terra', name: 'GPT-6.1 Terra', price: [1, 5] },
          { id: 'gpt-6.2-sol', name: 'GPT-6.2 Sol', price: [2, 10] },
        ],
      },
    } as Record<string, { name: string, api: string, keyUrl: string, billingUrl: string, limitsUrl: string, keyHint: string, models: { id: string, name: string, price: [number, number] }[] }>,
    /** [safe] The provider chosen until the reader picks one. */
    defaultProvider: 'anthropic',
    /** [safe] How hard the model thinks: 'low' | 'medium' | 'high'. Higher is slower and costs more. */
    effort: 'low' as 'low' | 'medium' | 'high',
    /** [safe] The longest answer, in tokens. A long speech's meaning fits in well under this. */
    maxTokens: 4000,
    /** [safe] Printed lines before and after the selection sent with it as context. */
    contextBefore: 20,
    contextAfter: 4,
    /** [safe] The most characters of context on each side, whatever the line count (long prose lines). */
    contextChars: 2000,
    /** [safe] The most characters a selection may have, to keep a mistaken select-all from costing money. */
    maxSelection: 6000,
    /**
     * [fixed] Your own texts are never sent anywhere unless the reader turns this on in
     * /settings (docs/DESIGN.md, Privacy: a pasted text may be copyrighted).
     */
    mineOffByDefault: true,
    /** [safe] The label over every meaning. */
    label: 'Modern meaning',
    /** [safe] Said under every meaning: what it is and that it can be wrong. */
    caveat: 'A plain-English paraphrase by a language model. It can be wrong; the text is what you learn.',
  },

  // ---------------------------------------------------------------------------------
  // Follow-up questions and saved questions (phase 3). Every question asked through
  // Modern meaning is kept, with its answer, in this browser and in backups, unless the
  // reader switches saving off in /settings.
  // ---------------------------------------------------------------------------------
  confusions: {
    /** [safe] The longest follow-up question, in characters. */
    maxQuestion: 500,
    /** [safe] The most follow-ups on one selection; each resends the conversation, so each costs more. */
    maxFollowUps: 6,
    /** [safe] The most characters of earlier questions and answers resent with a follow-up, newest kept. */
    historyChars: 6000,
    /** [safe] The longest answer kept or restored, in characters. */
    maxAnswer: 40000,
  },

  // ---------------------------------------------------------------------------------
  // Touch: highlighting with a finger, on phones and tablets (app/composables/useTouchSelect.ts).
  // ---------------------------------------------------------------------------------
  touch: {
    /** [safe] How far a finger moves, in pixels, before a touch is a drag and not a tap. */
    moveThreshold: 8,
    /** [safe] How near the top or bottom of the text, in pixels, a drag scrolls the page. */
    edge: 72,
    /** [safe] The most it scrolls per frame, in pixels. */
    speed: 12,
  },

  // ---------------------------------------------------------------------------------
  // Notes: your own notes on any words of any text, kept in this browser and in your
  // backups, never sent anywhere. Shown when reading; hidden in the drills.
  // ---------------------------------------------------------------------------------
  notes: {
    /** [safe] The longest note, in characters. */
    maxChars: 20000,
  },

  // ---------------------------------------------------------------------------------
  // My voice: your own reading of a passage, recorded a line at a time, kept on this
  // device and in your backups, never uploaded. It becomes the voice of that passage.
  // ---------------------------------------------------------------------------------
  recordings: {
    /** [safe] The longest single clip, in seconds; recording that line stops there. */
    maxSeconds: 120,
    /** [safe] How large recordings of speech are, in bits a second: 32000 is about 14 MB an hour. */
    bitsPerSecond: 32_000,
    /** [safe] The longest recitation in Compare, in seconds; recording stops there. It is kept only until the page is left. */
    maxReciteSeconds: 1200,
    /** [safe] The largest clip a backup may restore, in bytes. */
    maxBytes: 20_000_000,
  },

  // ---------------------------------------------------------------------------------
  // Rehearse: you take a part, the others' lines are given, and it stops at yours.
  // ---------------------------------------------------------------------------------
  rehearse: {
    /** [safe] How many of the last words before your line a cue-only run gives. */
    cueWords: 5,
    /** [safe] The speed of speech a timed run expects at pace 1, in words a minute. */
    wordsPerMinute: 150,
    /** [safe] What a timed run adds to each of your speeches, in milliseconds, to begin and to breathe. */
    extraMs: 1500,
    /** [safe] How long a scene waits for a browser that is still loading its voices, in milliseconds. */
    voicesMs: 3000,
    /** [safe] How fast you may ask a timed run to expect you. */
    pace: { min: 0.5, max: 2, default: 1, step: 0.1 },
  },

  // ---------------------------------------------------------------------------------
  // Debug log: kept in the visitor's own browser, off until they turn it on in Settings,
  // never sent anywhere (they can download it to send it themselves). No API keys and none
  // of their text are ever in it.
  // ---------------------------------------------------------------------------------
  debug: {
    /** [safe] The most entries kept; the oldest go first. */
    maxEntries: 300,
    /** [safe] The most characters the whole log may take in this browser's storage. */
    maxChars: 200000,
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
    /** [safe] The most rows drawn in “How it will look”, when adding or editing a text. */
    previewRows: 400,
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
    /**
     * [fixed] The backup file's format version. Raise it only with a migration in
     * app/storage/backup.ts. 2 added notes, 3 stress-mark edits, 4 recordings,
     * 5 saved questions; an older
     * backup restores with none of what it lacks.
     */
    formatVersion: 5,
  },

  // ---------------------------------------------------------------------------------
  // HTTP headers, served by nginx in production and by scripts/serve-static.mjs in
  // the tests. After a change: pnpm nginx-conf, then paste the result into Forge.
  // ---------------------------------------------------------------------------------
  headers: {
    /**
     * [care] The Content Security Policy. connect-src is how the browser enforces
     * "the app talks only to this site" (docs/DESIGN.md, Privacy). Loosening it is a
     * privacy decision, not a setting: add a source only with a reason. The one source
     * beyond this site is https://api.anthropic.com, for Modern meaning: called only
     * when a reader asks for a meaning, with the key they entered.
     * 'unsafe-inline' on scripts is needed by the small inline scripts Nuxt and the
     * theme loader put in the page.
     */
    contentSecurityPolicy: [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob:",
      "font-src 'self'",
      "connect-src 'self' https://api.anthropic.com https://api.openai.com",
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
      // [care] The microphone is allowed for this site only, for recording your own reading
      // (phase 2, My voice); camera and location stay off.
      'Permissions-Policy': 'camera=(), geolocation=(), microphone=(self)',
      // [care] HTTPS only, remembered for a year: visitors keep API keys in this site's
      // storage, so it must never load over plain HTTP. No includeSubDomains or preload:
      // both are hard to undo. (Security audit 2026-11-28, B1.)
      'Strict-Transport-Security': 'max-age=31536000',
      // [safe] No other site's window can keep a handle on this one. (Audit 2026-11-28, B2.)
      'Cross-Origin-Opener-Policy': 'same-origin',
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
    /**
     * [care] The health check for an uptime monitor (UptimeRobot): answers 200 with
     * {"status":"ok"} while nginx is serving the live release, and 503 if the release
     * has no health file. Never cached, never logged. Every other unknown path answers
     * 200 with the app shell, so point the monitor here, as a keyword monitor for
     * "ok". Changing it means re-pasting the nginx config and updating the monitor.
     */
    healthPath: '/health',
    keepReleases: 5,
    /** [safe] A spare port on the droplet for checking a release before it goes live. */
    checkPort: 4180,
    /** [safe] Where rebuild.sh writes a log per run, relative to the deploy user's home. */
    logDir: 'deploy-logs/utenat',
    /**
     * [safe] Paths that must answer 200, before and after a release goes live. Add a
     * path when a new kind of page appears (a play's reading view, for example).
     */
    smokePaths: ['/', '/200.html', '/manifest.webmanifest', '/icons/icon-192.png', '/icons/apple-touch-icon.png', '/og-image.png', '/version.json', '/health', '/shakespeare/macbeth/1.7', '/donne/poems/the-flea', '/milton/paradise-lost/1', '/blake/songs/the-tyger', '/king-james/psalms/23'],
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
