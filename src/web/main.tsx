// Entry of the web-app build (dist-web/): the book reader outside the extension.
import './chrome-shim';
import '../pages/reader/reader';

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}
