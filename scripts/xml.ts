// A small XML reader for the Folger files. They are well-formed, use double-quoted
// attributes, and contain no comments, CDATA, or DOCTYPE; the only entity in use is
// &amp;. Anything outside that is rejected rather than guessed at, so a new source
// file that needs more fails loudly in the tests.

export interface XmlElement {
  name: string
  attrs: Record<string, string>
  children: XmlNode[]
}
export type XmlNode = XmlElement | string

const entities: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }

function decode(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e: string) => {
    if (e[0] === '#') return String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10))
    const v = entities[e]
    if (v === undefined) throw new Error(`Unknown XML entity ${m}`)
    return v
  })
}

/** Parses a document and returns its root element. */
export function parseXml(src: string): XmlElement {
  const root: XmlElement = { name: '#document', attrs: {}, children: [] }
  const stack: XmlElement[] = [root]
  const tag = /<(\/?)([\w:.-]+)((?:\s+[\w:.-]+="[^"]*")*)\s*(\/?)>|<\?[\s\S]*?\?>|<!/g
  let last = 0
  for (let m = tag.exec(src); m; m = tag.exec(src)) {
    const top = stack[stack.length - 1]!
    if (m.index > last) top.children.push(decode(src.slice(last, m.index)))
    last = tag.lastIndex
    if (m[0].startsWith('<?')) continue
    if (m[0] === '<!') throw new Error(`Unsupported XML construct at offset ${m.index}`)
    const [, closing, name, attrText, selfClosing] = m as unknown as [string, string, string, string, string]
    if (closing) {
      if (top.name !== name) throw new Error(`Mismatched </${name}> at offset ${m.index}; open element is <${top.name}>`)
      stack.pop()
      continue
    }
    const attrs: Record<string, string> = {}
    for (const a of attrText.matchAll(/([\w:.-]+)="([^"]*)"/g)) attrs[a[1]!] = decode(a[2]!)
    const el: XmlElement = { name, attrs, children: [] }
    top.children.push(el)
    if (!selfClosing) stack.push(el)
  }
  if (stack.length !== 1) throw new Error(`Unclosed <${stack[stack.length - 1]!.name}>`)
  const doc = root.children.find((c): c is XmlElement => typeof c !== 'string')
  if (!doc) throw new Error('No root element')
  return doc
}

/** Every descendant element, in document order. */
export function* descendants(el: XmlElement): Generator<XmlElement> {
  for (const c of el.children) {
    if (typeof c === 'string') continue
    yield c
    yield* descendants(c)
  }
}

/** The first descendant element with this name. */
export function find(el: XmlElement, name: string): XmlElement | undefined {
  for (const d of descendants(el)) if (d.name === name) return d
  return undefined
}

/** All text inside an element, concatenated. */
export function textOf(el: XmlElement): string {
  return el.children.map(c => (typeof c === 'string' ? c : textOf(c))).join('')
}
