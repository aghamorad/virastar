// The selected text never goes in the page DOM, a URL, browser sync, or
// persistent storage. Only the newly opened extension tab can claim it once.
const pending = new Map();
const reviewPage = chrome.runtime.getURL('popup.html');
function discard(id, entry = pending.get(id)) {
  if (!entry || pending.get(id) !== entry) return;
  pending.delete(id);
  clearTimeout(entry.timer);
}
chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({id: 'virastar-edit-selection', title: 'بررسی متن در ویراستار…', contexts: ['selection']});
});
chrome.contextMenus.onClicked.addListener(async (info) => {
  if (info.menuItemId !== 'virastar-edit-selection' || typeof info.selectionText !== 'string' || !info.selectionText) return;
  if (pending.size >= 16) discard(pending.keys().next().value);
  const id = crypto.randomUUID();
  const url = reviewPage + '#' + id;
  // Do not truncate silently or retain unbounded selections in memory.
  const text = info.selectionText.length <= 20_000 ? info.selectionText : '';
  const tab = chrome.tabs.create({url});
  const entry = {text, tab, expires: Date.now() + 30_000};
  pending.set(id, entry);
  entry.timer = setTimeout(() => discard(id, entry), 30_000);
  try { await tab; } catch { discard(id, entry); }
});
chrome.runtime.onMessage.addListener((message, sender, reply) => {
  const id = message?.claim;
  if (typeof id !== 'string' || !sender.tab || (sender.url !== reviewPage && sender.url !== reviewPage + '#' + id) || sender.id !== chrome.runtime.id) return;
  const entry = pending.get(id);
  if (!entry || entry.expires <= Date.now()) { discard(id, entry); reply({text:''}); return; }
  entry.tab.then(tab => {
    if (pending.get(id) !== entry || tab.id !== sender.tab.id || entry.expires <= Date.now()) { reply({text:''}); return; }
    discard(id, entry);
    reply({text:entry.text});
  }).catch(() => reply({text:''}));
  return true;
});
