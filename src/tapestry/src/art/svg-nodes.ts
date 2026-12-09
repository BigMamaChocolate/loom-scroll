// caps: none
// Tapestry (art): draws one of the plugin's own fixed svg strings (an icon, a frame, a glyph) into an element as real
// nodes, with no raw HTML parsing (Obsidian's store rule: no innerHTML). The strings are the ones the drawing helpers
// make (art-icons.ts, look-symbols.ts, home-look-svg.ts ...): elements, double-quoted attributes, no scripts. The nodes
// come out the same as the browser's own parse of the string: same tags, namespace, attribute order and text.
// Tested in Node: tapestry/test/art/svg-nodes.test.js.

const SVG_NS = 'http://www.w3.org/2000/svg';
const XLINK_NS = 'http://www.w3.org/1999/xlink';
const XML_NS = 'http://www.w3.org/XML/1998/namespace';
const PREFIX_NS: Record<string, string> = { xlink: XLINK_NS, xml: XML_NS };
const HEX = 16;
const SHOWN = 40; // (characters of the bad markup an error shows)
const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

/** A parsed element of the string: its name, its attributes in written order, and its children. */
interface SvgNode {
  tag: string;
  attrs: [string, string][];
  children: (SvgNode | string)[];
}

// a tag of the string: close (`</g>`), or open (`<path d="..."/>`); its attributes are checked after
const TOKEN = /<\/([A-Za-z][\w:-]*)\s*>|<([A-Za-z][\w:-]*)((?:\s+[^\s=/>]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>/y;
const ATTR = /\s+([^\s=/>]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;

/** The text with its `&amp;`-style references turned into the characters (as the browser reads them). */
function decode(text: string): string {
  return text.replace(/&(?:#x([0-9a-fA-F]+)|#(\d+)|(\w+));/g, (whole: string, ...refs: string[]) => {
    const [hex, dec, name] = refs;
    if (hex) return String.fromCodePoint(parseInt(hex, HEX));
    if (dec) return String.fromCodePoint(Number(dec));
    return NAMED[name] ?? whole;
  });
}

/** The attributes of one open tag, as [name, value] pairs in the order written. */
function readAttrs(source: string): [string, string][] {
  const attrs: [string, string][] = [];
  for (const found of source.matchAll(ATTR)) attrs.push([found[1], decode(found[2] ?? found[3])]);
  return attrs;
}

/** The elements of an svg string as a tree. Throws when the string is not well formed (a bug in the drawing helper). */
function parseSvgMarkup(markup: string): (SvgNode | string)[] {
  const roots: (SvgNode | string)[] = [];
  const open: SvgNode[] = [];
  const add = (item: SvgNode | string) => (open.length ? open[open.length - 1].children : roots).push(item);
  let from = 0;
  while (from < markup.length) {
    const next = markup.indexOf('<', from);
    const end = next === -1 ? markup.length : next;
    if (end > from) add(decode(markup.slice(from, end)));
    if (next === -1) break;
    TOKEN.lastIndex = next;
    const token = TOKEN.exec(markup);
    if (!token) throw new Error(`svg-nodes: cannot read the markup at ${next}: ${markup.slice(next, next + SHOWN)}`);
    from = TOKEN.lastIndex;
    if (token[1]) {
      if (open.pop()?.tag !== token[1]) throw new Error(`svg-nodes: </${token[1]}> closes nothing`);
      continue;
    }
    const node: SvgNode = { tag: token[2], attrs: readAttrs(token[3]), children: [] };
    add(node);
    if (!token[4]) open.push(node);
  }
  if (open.length) throw new Error(`svg-nodes: <${open[open.length - 1].tag}> is never closed`);
  return roots;
}

/** One parsed item as a real node in the svg namespace. */
function makeNode(doc: Document, item: SvgNode | string): Node {
  if (typeof item === 'string') return doc.createTextNode(item);
  const element = doc.createElementNS(SVG_NS, item.tag);
  for (const [name, value] of item.attrs) {
    const prefix = name.split(':')[0];
    if (name.includes(':') && PREFIX_NS[prefix]) element.setAttributeNS(PREFIX_NS[prefix], name, value);
    else element.setAttribute(name, value);
  }
  for (const child of item.children) element.appendChild(makeNode(doc, child));
  return element;
}

/** Replaces what is in `holder` with the nodes of `markup` (what innerHTML would leave). @returns holder */
function drawSvgInto<T extends Element>(holder: T, markup: string): T {
  const doc = holder.ownerDocument || document;
  const nodes = parseSvgMarkup(markup).map((item) => makeNode(doc, item));
  while (holder.firstChild) holder.removeChild(holder.firstChild);
  for (const node of nodes) holder.appendChild(node);
  return holder;
}

if (typeof module !== 'undefined') module.exports = { drawSvgInto, parseSvgMarkup, SVG_NS };
