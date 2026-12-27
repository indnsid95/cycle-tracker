/* Hands Google's answer to the installed Android app, and to no other app. */
const answer = location.hash.slice(1);
history.replaceState(null, '', location.pathname);
if (/(^|&)state=/.test(answer)) {
  const link = 'intent://auth?' + answer.replace(/[^\w.~%&=+-]/g, encodeURIComponent) + '#Intent;scheme=cycletracker;package=app.cycletracker.mobile;end';
  document.getElementById('back').href = link;
  location.href = link;
}
