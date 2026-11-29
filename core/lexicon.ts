// Finding a word of the text in Schmidt's Shakespeare-Lexicon. Framework-free.

export interface LexEntry {
  /** The headword as printed: "Abate", "Bear". */
  head: string
  /** The entry in parts: its opening and each numbered sense. */
  senses: string[]
}

/** A headword or a word of the text as the index keys it: lower-case letters only. */
export const lexKey = (s: string) => s.toLowerCase().normalize('NFD').replace(/[’‘]/g, '\'').replace(/[^a-z]/g, '')
/** The chunk an entry is stored in: its first two letters. */
export const lexChunk = (key: string) => (key.length > 1 ? key.slice(0, 2) : `${key}_`)

const IRREGULAR: Record<string, string> = {
  am: 'be', are: 'be', art: 'be', is: 'be', was: 'be', were: 'be', wert: 'be', wast: 'be', been: 'be', hath: 'have', has: 'have', had: 'have', hast: 'have', hadst: 'have',
  doth: 'do', does: 'do', did: 'do', dost: 'do', done: 'do', didst: 'do', went: 'go', gone: 'go', came: 'come', saw: 'see', seen: 'see', gave: 'give', given: 'give', took: 'take', taken: 'take', could: 'can', couldst: 'can', cannot: 'can', bade: 'bid', beheld: 'behold', became: 'become', built: 'build', burnt: 'burn', beaten: 'beat', bred: 'breed', blown: 'blow', blew: 'blow', chid: 'chide', countrymen: 'countryman', center: 'centre', incarnadine: 'incarnardine', counselor: 'counsellor', would: 'will', should: 'shall', might: 'may', found: 'find', bound: 'bind', sat: 'sit', sent: 'send', spent: 'spend', led: 'lead', fled: 'fly', fought: 'fight', heard: 'hear', laid: 'lay', lain: 'lie', met: 'meet', paid: 'pay', sold: 'sell', shone: 'shine', shook: 'shake', stole: 'steal', stolen: 'steal', stuck: 'stick', swam: 'swim', woke: 'wake', forgot: 'forget', got: 'get', hid: 'hide', chose: 'choose',
  bore: 'bear', bare: 'bear', borne: 'bear', born: 'bear', spoke: 'speak', spake: 'speak', spoken: 'speak', broke: 'break', brake: 'break', broken: 'break', slew: 'slay', slain: 'slay', swore: 'swear', sworn: 'swear',
  wore: 'wear', worn: 'wear', tore: 'tear', torn: 'tear', knew: 'know', known: 'know', grew: 'grow', grown: 'grow', threw: 'throw', thrown: 'throw', drew: 'draw', drawn: 'draw', fell: 'fall', fallen: 'fall',
  held: 'hold', kept: 'keep', slept: 'sleep', wept: 'weep', felt: 'feel', left: 'leave', lost: 'lose', made: 'make', said: 'say', stood: 'stand', told: 'tell', thought: 'think', brought: 'bring', sought: 'seek', taught: 'teach', caught: 'catch', bought: 'buy',
  men: 'man', women: 'woman', children: 'child', feet: 'foot', teeth: 'tooth', mice: 'mouse', eyne: 'eye', kine: 'cow', rode: 'ride', rose: 'rise', wrote: 'write', writ: 'write', struck: 'strike', strook: 'strike', sang: 'sing', sung: 'sing', rung: 'ring', drank: 'drink', drunk: 'drink', began: 'begin', begun: 'begin', ran: 'run', won: 'win', hung: 'hang', clad: 'clothe', wrought: 'work', durst: 'dare', quoth: 'quoth', shalt: 'shall', wilt: 'will', canst: 'can', ours: 'our', better: 'good', best: 'good', worse: 'bad', worst: 'bad',
  us: 'we', these: 'this', those: 'that', whose: 'who', whom: 'who', gentlemen: 'gentleman', tis: 'it', twas: 'it', twere: 'it', twill: 'it', twould: 'it', th: 'the', youll: 'you', youre: 'you', theyll: 'they', id: 'i', wouldst: 'will', shouldst: 'shall', anything: 'any', everything: 'every', everyone: 'every', offense: 'offence', offenses: 'offence', defense: 'defence', honorable: 'honourable', marvelous: 'marvellous', mens: 'man', womens: 'woman', childrens: 'child', taen: 'take', yourselves: 'yourself', forsworn: 'forswear', meant: 'mean', villainy: 'villany', villainous: 'villanous', thieves: 'thief', wolves: 'wolf', blest: 'bless', stoln: 'steal', falln: 'fall', written: 'write', shown: 'show', begot: 'beget', mistook: 'mistake', bereft: 'bereave', driven: 'drive', dreamt: 'dream', chosen: 'choose', eaten: 'eat', crept: 'creep', scepter: 'sceptre', kinsmen: 'kinsman', servingmen: 'servingman', threatning: 'threaten', forgotten: 'forget', willful: 'wilful', brethren: 'brother', watry: 'watery', wandring: 'wander', gavst: 'give', forever: 'ever', human: 'humane',
}

/** The headwords a word of the text may be found under, likeliest first. */
export function lexCandidates(word: string): string[] {
  const raw = word.toLowerCase().replace(/[’‘]/g, '\'').replace(/^'|'$/g, '')
  const w = lexKey(raw)
  const out = [w]
  const add = (s: string) => s.length > 1 && !out.includes(s) && out.push(s)
  if (/'s$/.test(raw)) add(lexKey(raw.slice(0, -2)))
  if (/'d$/.test(raw)) ['', 'e', 'ed'].forEach(e => add(lexKey(raw.slice(0, -2)) + e))
  if (IRREGULAR[w]) add(IRREGULAR[w])
  for (const [end, adds] of [['ies', ['y']], ['ied', ['y']], ['iest', ['y']], ['ier', ['y']], ['eth', ['', 'e']], ['est', ['', 'e']], ['ing', ['', 'e']], ['ed', ['', 'e']], ['es', ['', 'e']], ['er', ['', 'e']], ['st', ['', 'e']], ['th', ['', 'e']], ['s', ['']], ['d', ['', 'e']], ['ly', ['']]] as const) {
    if (!w.endsWith(end) || w.length - end.length < 2) continue
    const stem = w.slice(0, -end.length)
    adds.forEach(a => add(stem + a))
    if (/([b-df-hj-np-tv-z])\1$/.test(stem)) add(stem.slice(0, -1))
  }
  // Spellings Schmidt's text has and Folger's modernizes.
  for (const c of [...out]) {
    if (/or$/.test(c)) add(c.replace(/or$/, 'our'))
    if (/ize$/.test(c)) add(c.replace(/ize$/, 'ise'))
    if (/^en/.test(c)) add(c.replace(/^en/, 'in'))
    if (/^in/.test(c)) add(c.replace(/^in/, 'en'))
  }
  return out
}
