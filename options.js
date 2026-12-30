const ids = ['repo', 'token', 'aiKey'];
const el = id => document.getElementById(id);
chrome.storage.local.get(ids).then(v => ids.forEach(i => el(i).value = v[i] || ''));
el('save').onclick = async () => {
  await chrome.storage.local.set(Object.fromEntries(ids.map(i => [i, el(i).value.trim()])));
  el('msg').textContent = 'Saved.';
};
