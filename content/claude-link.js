// Runs only on the page where Claude asks to read your board. It tells the page Harpoon is here, and when you press Allow
// it asks Harpoon to say yes, then sends you back to Claude.
document.documentElement.dataset.harpoon = 'here';
document.addEventListener('click', async e => {
  const b = e.target.closest && e.target.closest('#allow');
  if (!b || !e.isTrusted || b.disabled) return; // a real press only
  const err = document.getElementById('err'); err.textContent = ''; b.disabled = true; b.textContent = 'Linking…';
  let r;
  try { r = await chrome.runtime.sendMessage({ type: 'claude-allow' }); } catch { r = { error: 'Harpoon was just updated. Reload this page and press Allow again.' }; }
  if (r && r.to) { location.replace(r.to); return; }
  err.textContent = (r && r.error) || 'That didn’t work. Please try again.'; b.disabled = false; b.textContent = 'Allow';
});
