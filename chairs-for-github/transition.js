/* Page transition for image links (e.g. the spiky chair on "it's not ads"):
   1. the image grows from where it is to fill the screen
   2. the side panel wipes away to the left
   3. everything goes dark
   4. the next page fades in out of the black                       */
(function () {
  if (window.self !== window.top) return;                 // never in the Squarespace editor
  var KEY = 'ks-fade-in';

  /* ---------- arriving: fade the new page in from black ---------- */
  function fadeIn() {
    var html = document.documentElement;
    if (!html.classList.contains('ks-fade-in')) return;
    try { sessionStorage.removeItem(KEY); } catch (e) {}
    setTimeout(function () {
      html.classList.add('ks-fading');
      html.classList.remove('ks-fade-in');
      setTimeout(function () { html.classList.remove('ks-fading'); }, 1300);
    }, 250);
  }
  var css = document.createElement('style');
  css.textContent =
    'html.ks-fade-in{background:#000!important}' +
    'html.ks-fade-in body{opacity:0!important}' +
    'html.ks-fading{background:#000!important}' +
    'html.ks-fading body{transition:opacity 1.1s ease!important}' +
    '.ks-zoom{position:fixed;z-index:2147483000;background-size:cover;background-position:center;pointer-events:none;' +
      'transition:top .85s cubic-bezier(.7,0,.2,1),left .85s cubic-bezier(.7,0,.2,1),width .85s cubic-bezier(.7,0,.2,1),height .85s cubic-bezier(.7,0,.2,1),border-radius .85s}' +
    '.ks-dark{position:fixed;inset:0;z-index:2147483001;background:#000;opacity:0;pointer-events:none;transition:opacity .55s ease}';
  document.head.appendChild(css);
  try { if (sessionStorage.getItem(KEY)) document.documentElement.classList.add('ks-fade-in'); } catch (e) {}
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fadeIn); else fadeIn();

  /* ---------- leaving: grow, wipe, go dark, then go ---------- */
  var busy = false;
  document.addEventListener('click', function (e) {
    if (busy || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    var a = e.target.closest && e.target.closest('a[href]');
    if (!a && !(e.target.closest && e.target.closest('button, input, textarea, select'))) {
      // a caption sitting on top of a picture: use the picture's link underneath it
      var under = document.elementsFromPoint(e.clientX, e.clientY);
      for (var i = 0; i < under.length && !a; i++) {
        var l = under[i].closest && under[i].closest('a[href]');
        if (l && l.querySelector('img')) a = l;
      }
    }
    if (!a || a.target === '_blank' || a.origin !== location.origin) return;
    if (a.getAttribute('href').charAt(0) === '#') return;
    var img = a.querySelector('img');
    if (!img) return;                                     // only image links get this transition
    e.preventDefault();
    e.stopPropagation();                                  // the side-panel script doesn't also handle it
    busy = true;

    var r = img.getBoundingClientRect();
    var zoom = document.createElement('div');
    zoom.className = 'ks-zoom';
    zoom.style.backgroundImage = 'url("' + (img.currentSrc || img.src) + '")';
    zoom.style.top = r.top + 'px'; zoom.style.left = r.left + 'px';
    zoom.style.width = r.width + 'px'; zoom.style.height = r.height + 'px';
    var dark = document.createElement('div');
    dark.className = 'ks-dark';
    document.body.appendChild(zoom);
    document.body.appendChild(dark);
    img.style.visibility = 'hidden';

    // 1 + 2: the picture fills the screen while the side panel wipes left
    var marker = document.querySelector('.sticky-side');
    var side = marker && marker.closest('section');
    void zoom.offsetWidth;
    zoom.style.top = '0px'; zoom.style.left = '0px';
    zoom.style.width = '100vw'; zoom.style.height = '100vh';
    if (side) side.classList.add('ks-leaving');

    // 3: dark
    setTimeout(function () { dark.style.opacity = '1'; }, 750);
    // 4: go (the next page fades in from black)
    setTimeout(function () {
      try { sessionStorage.setItem(KEY, '1'); } catch (err) {}
      location.href = a.href;
    }, 1350);

    // coming back with the browser's back button: tidy up
    window.addEventListener('pageshow', function once() {
      window.removeEventListener('pageshow', once);
      zoom.remove(); dark.remove(); img.style.visibility = '';
      if (side) side.classList.remove('ks-leaving');
      busy = false;
    });
  }, true);
})();
