// Local reader for pasted module lists / descriptor text. Runs in the browser only; nothing is sent anywhere.
// (An AI-assisted version needs a backend, which this version doesn't have.)
const CODE = /\b([A-Z]{2,3}\d[A-Z0-9]{1,4})\b/;
let n = 0;
export const uid = () => `m${Date.now().toString(36)}${(n++).toString(36)}`;

function splitBlocks(text) {
  const lines = text.split(/\r?\n/).map((s) => s.trim());
  const withCode = lines.filter(Boolean).some((l) => CODE.test(l));
  const blocks = [];
  if (withCode) {
    for (const l of lines.filter(Boolean)) {
      if (CODE.test(l) || !blocks.length) blocks.push([l]); else blocks[blocks.length - 1].push(l);
    }
    return blocks;
  }
  let cur = [];
  for (const l of lines) { if (l) cur.push(l); else if (cur.length) { blocks.push(cur); cur = []; } }
  if (cur.length) blocks.push(cur);
  return blocks.length === 1 && blocks[0].length > 1 && !/%/.test(blocks[0][0]) ? blocks : blocks;
}

export function parseModules(text) {
  return splitBlocks(text || '').map((lines) => {
    let t = lines.join(' ; ');
    const code = (t.match(CODE) || [])[1] || '';
    const cm = t.match(/(\d{1,3})\s*(?:credits?|cr)\b/i) || t.match(/\bcredits?\s*[:=]?\s*(\d{1,3})/i);
    const credits = cm ? Number(cm[1]) : 20;
    const sm = t.match(/\b(?:semester|term)\s*([12])\b/i);
    const semester = sm ? Number(sm[1]) : /spring/i.test(t) ? 2 : 1;
    t = t.replace(code, ' ').replace(/(\d{1,3})\s*(?:credits?|cr)\b/ig, ' ').replace(/\bcredits?\s*[:=]?\s*\d{1,3}/ig, ' ')
      .replace(/\b(?:semester|term)\s*[12]\b/ig, ' ').replace(/\b(autumn|spring)\b/ig, ' ');
    const name = (t.split(/\s*[,;:(–—|]\s*|\s-\s|\d+(?:\.\d+)?\s*%/)[0] || '').replace(/\s+/g, ' ').trim() || code || 'Module';
    const assessments = [];
    const re = /([A-Za-z][A-Za-z' &\/-]*[A-Za-z])\s*(?:[:\-–]|\()?\s*(\d{1,3}(?:\.\d+)?)\s*%\)?/g;
    for (let m; (m = re.exec(t)); ) {
      const label = m[1].replace(/^\s*(?:and|with|plus|&)\s+/i, '').trim();
      if (label) assessments.push({ name: label.charAt(0).toUpperCase() + label.slice(1), weight: Number(m[2]), mark: null });
    }
    return { id: uid(), code, name: name.charAt(0).toUpperCase() + name.slice(1), credits, semester, assessments };
  }).filter((m) => m.code || m.assessments.length || m.name !== 'Module');
}
