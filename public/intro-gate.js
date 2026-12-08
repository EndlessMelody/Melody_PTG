// Decides, before the home page paints, whether the iris loading screen plays.
// A classic blocking script (not a module) so the overlay never flashes on visits that skip it.
// It plays once per tab session, never with reduced motion, a deep link (#hash) or ?stage=off,
// and not for automated browsers unless the URL asks for it with ?intro=play.
(function () {
  try {
    var root = document.documentElement;
    var query = location.search;
    var forced = /[?&]intro=play\b/.test(query);
    var reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    try {
      reduced = reduced || localStorage.getItem('melody-motion') === 'reduced';
    } catch (e) {}
    var seen = false;
    try {
      seen = sessionStorage.getItem('melody-intro') === 'seen';
    } catch (e) {}
    var plays =
      forced ||
      (!reduced &&
        !seen &&
        !location.hash &&
        !navigator.webdriver &&
        !/[?&](stage=off|intro=off)\b/.test(query));
    if (plays) root.setAttribute('data-intro', 'play');
  } catch (e) {}
})();
