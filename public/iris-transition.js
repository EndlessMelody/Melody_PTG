// Iris page transitions (src/styles/transitions.css): the new page opens out of an aperture
// centred where the visitor clicked. A classic script in <head> (not a module) so `pagereveal`
// is listened for before the new page's first frame. The old page stores the click point when it
// hands over (`pageswap`); the new page reads it once. Keyboard navigation opens from the centre.
(function () {
  var KEY = 'melody-iris';
  var last = null;
  addEventListener(
    'pointerdown',
    function (event) {
      last = { x: (event.clientX / innerWidth) * 100, y: (event.clientY / innerHeight) * 100 };
    },
    { capture: true, passive: true },
  );
  addEventListener('keydown', function (event) {
    if (event.key === 'Enter' || event.key === ' ') last = null;
  });
  addEventListener('pageswap', function (event) {
    if (!event.viewTransition) return;
    try {
      var point = last || { x: 50, y: 50 };
      sessionStorage.setItem(KEY, JSON.stringify({ x: point.x, y: point.y, t: Date.now() }));
    } catch (e) {}
  });
  addEventListener('pagereveal', function (event) {
    var saved = null;
    try {
      saved = JSON.parse(sessionStorage.getItem(KEY) || 'null');
      sessionStorage.removeItem(KEY);
    } catch (e) {}
    if (!event.viewTransition || !saved || Date.now() - saved.t > 5000) return;
    var clamp = function (v) {
      return Math.max(0, Math.min(100, Number(v) || 50));
    };
    var style = document.documentElement.style;
    style.setProperty('--iris-x', clamp(saved.x) + '%');
    style.setProperty('--iris-y', clamp(saved.y) + '%');
    event.viewTransition.finished.finally(function () {
      style.removeProperty('--iris-x');
      style.removeProperty('--iris-y');
    });
  });
})();
