// caps: none
// Shuttle (view-model) mapper `work-shelf` (channel shelf; kind project): the project shelf, eight newest project notes
// as tiles (zones.js 214-217). The Work and the Personal Home both run it (`host` is only a label; nothing reads it).
// One card of type 'shelf' per project; tile = { name, tone, path, img } as the page draws it. Tones cycle; img comes
// from host.coverUrl.
const loomMapWorkShelf = {
  id: 'work-shelf',
  caps: [],
  host: 'work',
  channel: 'shelf',
  kinds: ['project'],
  tileLimit: 8,
  tones: ['accent', 'paper', 'panel', 'stone', 'teal'],
  present(findings, ctx) {
    const { now, host } = ctx;
    const newest = findings.slice().sort((first, second) => second.data.mtime - first.data.mtime);
    return newest.slice(0, loomMapWorkShelf.tileLimit).map((found, index) => {
      const tone = loomMapWorkShelf.tones[index % loomMapWorkShelf.tones.length];
      const img = host.coverUrl ? host.coverUrl(host.noteMeta(found.subject)) : null;
      const sub = found.data.subtitle || ''; // (the note's subtitle: property; none, no line under the name)
      const recordId = 'shelf:' + found.subject;
      return {
        id: recordId,
        key: recordId,
        type: 'shelf',
        source: 'Projects',
        moment: 'other',
        paths: [found.subject],
        actions: [],
        stamp: now,
        findings: [],
        tile: { name: found.data.name, tone, path: found.subject, img, ...(sub ? { sub } : {}) }
      };
    });
  }
};

if (typeof module !== 'undefined') module.exports = { loomMapWorkShelf };
