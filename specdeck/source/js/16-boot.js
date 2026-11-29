// ---------- boot ----------
if (IN_NB) {
  [...$('mode').options].forEach((o) => {
    if (['selection', 'titles', 'json'].includes(o.value)) o.remove();
  });
  $('mode').options[0].textContent = 'Write the whole notebook (every box)';
  $('hdr').checked = true;
  $('lay').checked = false;
  ['hdr', 'lay'].forEach((k) => ($(k).parentNode.style.display = 'none'));
}
buildPalette();
state.lib = loadLib();
state.ix = -1;
// an empty file opens onto a blank canvas; a file with exactly one deck opens that deck
function boot() {
  if (!state.lib.length) newDeck();
  else if (state.lib.length === 1) openDeck(0);
  else showView();
}
boot();
if (embedded) {
  window.parent.postMessage({ specdeck: 'ready' }, '*');
  setTimeout(() => {
    if (!live) {
      live = true;
    }
  }, 3000);
}
