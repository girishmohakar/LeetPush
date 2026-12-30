async function gql(query, variables) {
  const csrf = document.cookie.match(/csrftoken=([^;]+)/)?.[1] || '';
  const r = await fetch('/graphql/', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-csrftoken': csrf },
    body: JSON.stringify({ query, variables })
  });
  const j = await r.json();
  if (j.errors) throw new Error(j.errors[0].message);
  return j.data;
}

async function load(id) {
  let s;
  // details can lag a moment behind the verdict
  for (let i = 0; i < 5 && !s; i++) {
    s = (await gql(`query($id:Int!){submissionDetails(submissionId:$id){
      code runtime runtimeDisplay memoryDisplay runtimePercentile memoryPercentile runtimeDistribution
      lang{name verboseName} question{titleSlug}}}`, { id })).submissionDetails;
    if (!s) await new Promise(r => setTimeout(r, 1000));
  }
  if (!s) throw new Error('Submission details not available.');
  const { question: q } = await gql(`query($slug:String!){question(titleSlug:$slug){
    questionFrontendId title titleSlug content difficulty topicTags{name}}}`, { slug: s.question.titleSlug });
  return { s, q };
}

const send = msg => chrome.runtime.sendMessage(msg).then(r => {
  if (r?.error) throw new Error(r.error);
  return r;
});

function popup({ s, q }) {
  document.getElementById('leetpush')?.remove();
  const host = document.createElement('div');
  host.id = 'leetpush';
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `<style>
    .box{position:fixed;right:20px;bottom:20px;z-index:2147483647;width:340px;max-height:85vh;overflow:auto;
      background:#fff;color:#1f2328;border:1px solid #d0d7de;border-top:4px solid #2da44e;border-radius:8px;
      padding:16px;font:14px system-ui,sans-serif;box-shadow:0 12px 32px #0004}
    h3{margin:0 0 4px;font-size:16px} p{margin:4px 0;color:#59636e}
    label{display:block;margin-top:10px}
    input:not([type=checkbox]),textarea{box-sizing:border-box;width:100%;padding:6px;font:inherit;
      background:#fff;color:inherit;border:1px solid #d0d7de;border-radius:6px}
    button{margin:12px 8px 0 0;padding:7px 12px;border:1px solid #d0d7de;border-radius:6px;background:#f6f8fa;color:#1f2328;cursor:pointer}
    #push{background:#1a7f37;border-color:#1a7f37;color:#fff}
  </style>
  <div class="box">
    <h3></h3><p id="meta"></p>
    <label>Time complexity<input id="time" placeholder="O(n)"></label>
    <label>Space complexity<input id="space" placeholder="O(1)"></label>
    <label>Notes<textarea id="notes" rows="4" placeholder="Approach, mistakes, edge cases"></textarea></label>
    <label><input type="checkbox" id="revisit"> Mark for revision</label>
    <button id="push">Push to GitHub</button><button id="ai">Estimate complexity</button><button id="skip">Skip</button>
    <p id="status" role="status"></p>
  </div>`;
  const $ = x => root.querySelector(x);
  $('h3').textContent = `${q.questionFrontendId}. ${q.title}`;
  const pct = n => n == null ? 'n/a' : n.toFixed(1) + '%';
  $('#meta').textContent = `Runtime ${s.runtimeDisplay} (beats ${pct(s.runtimePercentile)}), memory ${s.memoryDisplay} (beats ${pct(s.memoryPercentile)})`;
  // keep typing from triggering LeetCode shortcuts
  ['keydown', 'keyup', 'keypress'].forEach(e => host.addEventListener(e, ev => ev.stopPropagation()));

  const run = async (btn, text, fn) => {
    btn.disabled = true;
    $('#status').textContent = text;
    try { await fn(); } catch (e) { $('#status').textContent = e.message; }
    btn.disabled = false;
  };
  $('#skip').onclick = () => host.remove();
  $('#ai').onclick = e => run(e.target, 'Estimating…', async () => {
    const r = await send({ type: 'estimate', code: s.code });
    $('#time').value = r.time;
    $('#space').value = r.space;
    $('#status').textContent = 'AI estimate. Check it before pushing.';
  });
  $('#push').onclick = e => run(e.target, 'Pushing…', async () => {
    await send({ type: 'push', s, q, form: {
      time: $('#time').value, space: $('#space').value,
      notes: $('#notes').value, revisit: $('#revisit').checked } });
    $('#status').textContent = 'Pushed.';
    setTimeout(() => host.remove(), 1500);
  });
  document.body.append(host);
}

window.addEventListener('message', e => {
  if (e.source !== window || e.data?.source !== 'leetpush') return;
  load(e.data.id).then(popup).catch(err => alert('LeetPush: ' + err.message));
});
