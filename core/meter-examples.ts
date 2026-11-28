// The lines quoted on the Meter page. Those with `at` are in the library, and a test checks
// each word for word against its text, and that the app names its meter as the page does.

export interface Example { text: string, by: string, at?: [work: string, line: string], foot?: 'iambic' | 'trochaic', feet?: number, note?: string, marks?: string }

export const EX = {
  pentameter: { text: 'But soft, what light through yonder window breaks?', by: 'Romeo and Juliet', at: ['shakespeare/romeo-and-juliet', '2.2.2'], foot: 'iambic', feet: 5 },
  milton: { text: 'Of that forbidden tree whose mortal taste', by: 'Paradise Lost', at: ['milton/paradise-lost', '1.2'] },
  plain: { text: 'If it were done when ’tis done, then ’twere well', by: 'Macbeth', at: ['shakespeare/macbeth', '1.7.1'], foot: 'iambic', feet: 5 },
  feminine: { text: 'To be or not to be—that is the question:', by: 'Hamlet', at: ['shakespeare/hamlet', '3.1.64'], foot: 'iambic', feet: 5, note: 'feminine' },
  inverted: { text: 'Whether ’tis nobler in the mind to suffer', by: 'Hamlet', at: ['shakespeare/hamlet', '3.1.65'], foot: 'iambic', feet: 5, note: 'inverted' },
  trochaic: { text: 'Double, double toil and trouble;', by: 'Macbeth, the witches', at: ['shakespeare/macbeth', '4.1.10'], foot: 'trochaic', feet: 4 },
  catalectic: { text: 'Tyger Tyger, burning bright,', by: 'Blake, The Tyger', at: ['blake/songs', 'the-tyger.1'], foot: 'trochaic', feet: 4, note: 'catalectic' },
  tetrameter: { text: 'Those lips that Love’s own hand did make', by: 'Sonnet 145', at: ['shakespeare/sonnets', '145.1'], foot: 'iambic', feet: 4 },
  spondee: { text: 'Rocks, caves, lakes, fens, bogs, dens, and shades of death—', by: 'Paradise Lost', at: ['milton/paradise-lost', '2.621'] },
  puck: { text: 'If we shadows have offended,', by: 'A Midsummer Night’s Dream, Puck', at: ['shakespeare/a-midsummer-nights-dream', '5.1.440'], foot: 'trochaic', feet: 4 },
  elision: { text: 'From heaven to hell is flown away.', by: 'Sonnet 145', at: ['shakespeare/sonnets', '145.12'], foot: 'iambic', feet: 4 },
  anapest: { text: 'The Assyrian came down like the wolf on the fold', by: 'Byron, The Destruction of Sennacherib' },
  dactyl: { text: 'Half a league, half a league, / Half a league onward', by: 'Tennyson, The Charge of the Light Brigade' },
} satisfies Record<string, Example>
