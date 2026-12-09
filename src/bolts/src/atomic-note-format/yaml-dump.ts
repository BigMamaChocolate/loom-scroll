// caps: none
// Bolts (pure): a front matter mapping written as PyYAML writes it (safe_dump, keys in order, block style, lists flush
// under their key, dates and date-times unquoted). Not carried over from PyYAML: wrapping a very long value, and the
// "? key" form for a key that is empty or longer than 128 characters.
// dumpYamlMapping(meta) -> the YAML text, ending in a new line ("{}\n" for an empty mapping)
// Tested in Node (test/atomic-note-format/yaml-dump.test.js).
const { formatScalar } = require('./yaml-scalar.ts');
const { isYamlDate, isYamlDateTime } = require('./yaml-value.ts');

const NESTED_INDENT = 2;

type YamlMapping = Record<string, unknown>;

function isMapping(value: unknown): value is YamlMapping {
  return (
    Boolean(value) && typeof value === 'object' && !Array.isArray(value) && !isYamlDate(value) && !isYamlDateTime(value)
  );
}

function isBlockCollection(value: unknown): boolean {
  if (Array.isArray(value)) return value.length > 0;
  return isMapping(value) && Object.keys(value).length > 0;
}

function formatNumber(value: number): string {
  if (Number.isNaN(value)) return '.nan';
  if (!Number.isFinite(value)) return value > 0 ? '.inf' : '-.inf';
  return String(value);
}

/** One value that fits after "key: " or "- " on the same line. */
function formatInline(value: unknown): string {
  if (value === null || value === undefined) return 'null';
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'number') return formatNumber(value);
  if (Array.isArray(value)) return '[]';
  if (isYamlDate(value) || isYamlDateTime(value)) return (value as { iso: string }).iso;
  if (isMapping(value)) return '{}';
  return formatScalar(String(value));
}

function dumpMappingLines(mapping: YamlMapping, indent: number): string[] {
  const pad = ' '.repeat(indent);
  const lines: string[] = [];
  for (const [key, value] of Object.entries(mapping)) {
    const label = formatScalar(key);
    if (!isBlockCollection(value)) {
      lines.push(`${pad}${label}: ${formatInline(value)}`);
      continue;
    }
    lines.push(`${pad}${label}:`);
    const innerIndent = Array.isArray(value) ? indent : indent + NESTED_INDENT;
    lines.push(...dumpBlockLines(value, innerIndent));
  }
  return lines;
}

function dumpSequenceLines(items: unknown[], indent: number): string[] {
  const pad = ' '.repeat(indent);
  const lines: string[] = [];
  for (const item of items) {
    if (!isBlockCollection(item)) {
      lines.push(`${pad}- ${formatInline(item)}`);
      continue;
    }
    const inner = dumpBlockLines(item, indent + NESTED_INDENT);
    lines.push(`${pad}- ${inner[0].slice(indent + NESTED_INDENT)}`, ...inner.slice(1));
  }
  return lines;
}

function dumpBlockLines(value: unknown, indent: number): string[] {
  return Array.isArray(value) ? dumpSequenceLines(value, indent) : dumpMappingLines(value as YamlMapping, indent);
}

function dumpYamlMapping(meta: YamlMapping): string {
  if (Object.keys(meta).length === 0) return '{}\n';
  return `${dumpMappingLines(meta, 0).join('\n')}\n`;
}

if (typeof module !== 'undefined') module.exports = { dumpYamlMapping };
