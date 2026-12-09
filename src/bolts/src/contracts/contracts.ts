// caps: none
// Bolts (model): the shape checks for every stored or passed format (contract D8).
// loomCheck.finding(x) / card(x) / job(x) / mapper(x) / command(x) / hubRecord(x) -> a list of problems, [] when valid.
// A record without `v` is accepted as v0. Helpers are properties of the one exported name (contract D6).
const { LOOM_CAPS } = require('../caps/caps.ts');

// 'string' | 'number' | 'boolean' | 'array' | 'object' | 'function' | 'text-or-number' | [allowed words]; a trailing
// '?' makes the field optional
type FieldKind = string | string[];
type FieldKinds = Record<string, FieldKind>;

const loomCheck = {
  // fieldKinds: field -> kind. A trailing '?' makes the field optional.
  shape(value: any, fieldKinds: FieldKinds, label: string): string[] {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return [`${label} is not an object`];
    const problems: string[] = [];
    for (const [field, expected] of Object.entries(fieldKinds)) {
      const isOptional = typeof expected === 'string' && expected.endsWith('?');
      const kind = typeof expected === 'string' ? expected.replace('?', '') : expected;
      if (value[field] === undefined) {
        if (!isOptional) problems.push(`${label}.${field} is missing`);
      } else if (!loomCheck.isKind(value[field], kind)) {
        problems.push(`${label}.${field} should be ${Array.isArray(kind) ? 'one of ' + kind.join('/') : kind}`);
      }
    }
    return problems;
  },

  isKind(value: any, kind: FieldKind): boolean {
    if (Array.isArray(kind)) return kind.includes(value);
    if (kind === 'array') return Array.isArray(value);
    if (kind === 'object') return !!value && typeof value === 'object' && !Array.isArray(value);
    if (kind === 'text-or-number') return typeof value === 'string' || typeof value === 'number';
    return typeof value === kind;
  },

  // each member of value[field] must satisfy fieldKinds
  members(value: any, field: string, fieldKinds: FieldKinds): string[] {
    if (!Array.isArray(value[field])) return [];
    const problemLists = value[field].map((item, position) =>
      loomCheck.shape(item, fieldKinds, `${field}[${position}]`)
    );
    return [].concat(...problemLists);
  },

  finding(found: any): string[] {
    const problems = loomCheck.shape(
      found,
      {
        v: 'number?',
        id: 'string',
        job: 'string',
        kind: 'string',
        subject: 'string',
        made: 'number',
        by: 'string',
        sources: 'array',
        quotes: 'array',
        data: 'object',
        guess: 'boolean',
        fresh: ['live', 'daily', 'asked']
      },
      'finding'
    );
    if (problems.length) return problems;
    if (found['v'] !== undefined && found['v'] > 1) problems.push('finding.v is newer than this reader knows');
    if (!found.id.startsWith(found.job + ':')) problems.push('finding.id should start with the job id and a colon');
    problems.push(...loomCheck.members(found, 'sources', { path: 'string', hash: 'string', mtime: 'number' }));
    problems.push(...loomCheck.members(found, 'quotes', { text: 'string', path: 'string', line: 'number?' }));
    return problems;
  },

  card(card: any): string[] {
    const problems = loomCheck.shape(
      card,
      {
        id: 'string',
        key: 'string',
        type: 'string',
        source: 'string',
        moment: 'string',
        paths: 'array',
        actions: 'array',
        stamp: 'text-or-number',
        findings: 'array',
        tag: 'string?',
        title: 'string?',
        text: 'string?',
        guess: 'boolean?',
        fresh: 'string?'
      },
      'card'
    );
    if (problems.length) return problems;
    const maxActions = 5;
    if (card.actions.length > maxActions) problems.push(`card.actions has more than ${maxActions}`);
    problems.push(
      ...loomCheck.members(card, 'actions', { id: 'string', label: 'string', style: 'string?', path: 'string?' })
    );
    return problems;
  },

  // every cap listed must be one of LOOM_CAPS (contract D10); [] means none
  capsProblems(value: any, label: string): string[] {
    if (!Array.isArray(value.caps)) return [];
    return value.caps
      .filter((cap) => !LOOM_CAPS.includes(cap))
      .map((cap) => `${label}.caps has an unknown cap: ${cap}`);
  },

  job(job: any): string[] {
    const problems = loomCheck.shape(
      job,
      {
        id: 'string',
        version: 'text-or-number',
        by: ['rules', 'model'],
        fresh: ['live', 'daily', 'asked'],
        kinds: 'array',
        wakes: 'array',
        cap: 'number',
        capPerNote: 'number?',
        caps: 'array',
        reads: 'function',
        run: 'function',
        runNote: 'function?',
        apply: 'function?',
        noteWake: 'function?'
      },
      'job'
    );
    return problems.length ? problems : loomCheck.capsProblems(job, 'job');
  },

  mapper(mapper: any): string[] {
    const problems = loomCheck.shape(
      mapper,
      { id: 'string', host: 'string', channel: 'string', kinds: 'array', caps: 'array', present: 'function' },
      'mapper'
    );
    return problems.length ? problems : loomCheck.capsProblems(mapper, 'mapper');
  },

  command(command: any): string[] {
    const problems = loomCheck.shape(
      command,
      {
        v: 'number?',
        cardId: 'string',
        actionId: 'string',
        key: 'string',
        findingIds: 'array',
        ctx: 'object'
      },
      'command'
    );
    if (!problems.length && command['v'] !== undefined && command['v'] > 1)
      problems.push('command.v is newer than this reader knows');
    return problems;
  },

  hubRecord(record: any): string[] {
    return loomCheck.shape(
      record,
      { v: 'number?', id: 'string', to: 'string', kind: 'string?', rev: 'number?', body: 'string?' },
      'hubRecord'
    );
  }
};

if (typeof module !== 'undefined') module.exports = { loomCheck };
