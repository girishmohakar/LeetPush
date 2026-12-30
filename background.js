const EXT = { python: 'py', python3: 'py', cpp: 'cpp', c: 'c', java: 'java', javascript: 'js', typescript: 'ts',
  csharp: 'cs', golang: 'go', rust: 'rs', kotlin: 'kt', swift: 'swift', ruby: 'rb', mysql: 'sql',
  mssql: 'sql', oraclesql: 'sql', postgresql: 'sql', scala: 'scala', php: 'php', dart: 'dart' };

chrome.action.onClicked.addListener(() => chrome.runtime.openOptionsPage());

chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
  const job = msg.type === 'push' ? push(msg) : estimate(msg.code);
  job.then(reply).catch(e => reply({ error: e.message }));
  return true;
});

async function estimate(code) {
  const { aiKey } = await chrome.storage.local.get('aiKey');
  if (!aiKey) throw new Error('Add an Anthropic API key in settings, or type the values yourself.');
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': aiKey,
      'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
    body: JSON.stringify({ model: 'claude-haiku-5-5', max_tokens: 1000, messages: [{ role: 'user', content:
      'Give the time and space complexity of this code. Reply only with JSON {"time":"O(..)","space":"O(..)"}.\n\n' + code }] })
  });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error?.message || 'Estimate failed.');
  const text = j.content.map(c => c.text || '').join('');
  return JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));
}

function graph(s) {
  let d;
  try { d = JSON.parse(s.runtimeDistribution).distribution.map(([x, y]) => [Number(x), Number(y)]); } catch { return null; }
  if (!d.length) return null;
  const max = Math.max(...d.map(p => p[1])), w = 600 / d.length;
  const mine = d.reduce((b, p, i) => Math.abs(p[0] - s.runtime) < Math.abs(d[b][0] - s.runtime) ? i : b, 0);
  const bars = d.map((p, i) => {
    const h = p[1] / max * 170;
    return `<rect x="${i * w}" y="${200 - h}" width="${w * 0.8}" height="${h}" fill="${i === mine ? '#1a7f37' : '#9aa4af'}"/>`;
  }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 230" font-family="sans-serif" font-size="13">
<rect width="600" height="230" fill="#fff"/>${bars}
<text x="0" y="18">Your runtime: ${s.runtimeDisplay}, beats ${s.runtimePercentile?.toFixed(1)}%</text>
<text x="0" y="220">${d[0][0]} ms</text><text x="600" y="220" text-anchor="end">${d.at(-1)[0]} ms</text></svg>`;
}

async function push({ s, q, form }) {
  const { token, repo } = await chrome.storage.local.get(['token', 'repo']);
  if (!token || !repo) { chrome.runtime.openOptionsPage(); throw new Error('Add your GitHub token and repo, then push again.'); }
  const gh = async (path, body, method = body ? 'POST' : 'GET', raw) => {
    const r = await fetch(`https://api.github.com/repos/${repo}${path}`, {
      method, cache: 'no-store', body: body && JSON.stringify(body),
      headers: { authorization: `Bearer ${token}`, accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json' }
    });
    if (raw && r.status === 404) return '{}';
    if (!r.ok) throw new Error(`GitHub ${r.status}: ${(await r.json()).message}`);
    return raw ? r.text() : r.json();
  };

  const branch = (await gh('')).default_branch;
  const getHead = async () => (await gh(`/git/ref/heads/${branch}`)).object.sha;
  const head = await getHead().catch(async err => {
    if (!err.message.startsWith('GitHub 409')) throw err;
    // empty repo: create the first commit, then carry on
    await gh('/contents/README.md', { message: 'Initialize repository', content: btoa('# LeetCode solutions\n') }, 'PUT');
    return getHead();
  });
  const baseTree = (await gh(`/git/commits/${head}`)).tree.sha;
  const db = JSON.parse(await gh(`/contents/stats.json?ref=${head}`, null, 'GET', true));

  const id = q.questionFrontendId;
  const file = `solution.${EXT[s.lang.name] || 'txt'}`;
  const old = db[id] || {};
  const e = db[id] = {
    title: q.title, dir: old.dir || `${id.padStart(4, '0')}-${q.titleSlug}`, difficulty: q.difficulty, topics: q.topicTags.map(t => t.name),
    languages: [...new Set([...(old.languages || []), s.lang.verboseName])],
    time: form.time || old.time || '', space: form.space || old.space || '',
    notes: form.notes || old.notes || '', revisit: form.revisit,
    date: new Date().toISOString().slice(0, 10)
  };
  // move every problem into the folder of its first topic
  const moves = [];
  for (const p of Object.values(db)) {
    const want = `${(p.topics[0] || 'Other').replace(/[^\w]+/g, '-')}/${p.dir.split('/').pop()}`;
    if (p.dir !== want) moves.push([p.dir + '/', want + '/']);
    p.dir = want;
  }
  const dir = e.dir;
  const svg = graph(s);
  const readme = `# ${id}. ${q.title}

**Difficulty:** ${q.difficulty}
**Topics:** ${e.topics.join(', ')}
**Link:** https://leetcode.com/problems/${q.titleSlug}/

## Problem
${q.content || '_Statement not available._'}

## Latest solution: [${s.lang.verboseName}](${file})
| | Result | Beats | Complexity |
|---|---|---|---|
| Time | ${s.runtimeDisplay} | ${s.runtimePercentile?.toFixed(1) ?? 'n/a'}% | ${e.time || 'not set'} |
| Space | ${s.memoryDisplay} | ${s.memoryPercentile?.toFixed(1) ?? 'n/a'}% | ${e.space || 'not set'} |

${svg ? '![Runtime distribution](runtime.svg)' : ''}

## Notes
${e.notes || '_None_'}
`;

  const all = Object.entries(db).sort((a, b) => a[0] - b[0]);
  const count = list => Object.entries(list.reduce((m, k) => (m[k] = (m[k] || 0) + 1, m), {}))
    .sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k}: ${n}`).join(', ');
  const row = ([n, p]) => `| ${n} | [${p.title}](${p.dir}/) | ${p.difficulty} | ${p.topics.join(', ')} | ${p.date} |`;
  const table = rows => `| # | Problem | Difficulty | Topics | Last solved |\n|---|---|---|---|---|\n${rows.map(row).join('\n')}`;
  const revise = all.filter(([, p]) => p.revisit);
  const byTopic = [...new Set(all.flatMap(([, p]) => p.topics))].sort()
    .map(t => `### ${t}\n${table(all.filter(([, p]) => p.topics.includes(t)))}`).join('\n\n');
  const index = `# LeetCode progress

**Solved:** ${all.length}
**By difficulty:** ${count(all.map(([, p]) => p.difficulty))}
**By topic:** ${count(all.flatMap(([, p]) => p.topics))}

## To revise
${revise.length ? table(revise) : '_Nothing marked._'}

## By topic
${byTopic || '_No topics yet._'}

## All problems
${table(all)}
`;

  // only the part between the markers is rewritten, so your own text stays
  async function rootReadme() {
    const read = await gh(`/contents/README.md?ref=${head}`, null, 'GET', true);
    const current = read === '{}' ? '# LeetCode solutions\n' : read;
    const start = '<!-- leetpush:start -->', end = '<!-- leetpush:end -->';
    const block = `${start}\n${index}\n${end}`;
    const a = current.indexOf(start), b = current.indexOf(end);
    return a >= 0 && b > a
      ? current.slice(0, a) + block + current.slice(b + end.length)
      : `${current.trimEnd()}\n\n${block}\n`;
  }
  const files = { 'README.md': await rootReadme(), [`${dir}/${file}`]: s.code + '\n', [`${dir}/README.md`]: readme,
    'stats.json': JSON.stringify(db, null, 2) };
  if (svg) files[`${dir}/runtime.svg`] = svg;
  const entries = Object.entries(files).map(([path, content]) => ({ path, content, mode: '100644', type: 'blob' }));
  if (moves.length) {
    const current = await gh(`/git/trees/${baseTree}?recursive=1`);
    if (current.truncated) throw new Error('Repo is too large to reorganize automatically.');
    for (const f of current.tree.filter(f => f.type === 'blob')) {
      const move = moves.find(([from]) => f.path.startsWith(from));
      if (!move) continue;
      const path = move[1] + f.path.slice(move[0].length);
      if (!files[path]) entries.push({ path, sha: f.sha, mode: f.mode, type: 'blob' });
      entries.push({ path: f.path, sha: null, mode: f.mode, type: 'blob' });
    }
  }
  // drop the INDEX.md made by earlier versions
  const oldIndex = await gh(`/contents/INDEX.md?ref=${head}`, null, 'GET', true);
  if (oldIndex.startsWith('# LeetCode progress')) entries.push({ path: 'INDEX.md', sha: null, mode: '100644', type: 'blob' });
  const tree = await gh('/git/trees', { base_tree: baseTree, tree: entries });
  const commit = await gh('/git/commits', { message: `${id}. ${q.title} (${s.lang.verboseName})`, tree: tree.sha, parents: [head] });
  await gh(`/git/refs/heads/${branch}`, { sha: commit.sha }, 'PATCH');
  return { ok: true };
}
