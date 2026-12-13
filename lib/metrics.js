import { config } from './config.js';
import { read, write } from './store.js';

export const canMeasure = /^G-[A-Z0-9]{6,16}$/.test(config.measurementId);
export const canAdvertise =
  /^ca-pub-\d{16}$/.test(config.adClient) &&
  Object.values(config.adSlots).some((id) => /^\d{8,12}$/.test(id));
function script(id, url) {
  if (document.getElementById(id)) return;
  const node = document.createElement('script');
  node.id = id;
  node.async = true;
  node.src = url;
  node.crossOrigin = 'anonymous';
  document.head.appendChild(node);
}
export function activate() {
  if (read('consent', '') !== 'yes') return;
  if (canMeasure && !document.getElementById('radar-stats')) {
    window.dataLayer = window.dataLayer || [];
    window.gtag =
      window.gtag ||
      function () {
        window.dataLayer.push(arguments);
      };
    window.gtag('js', new Date());
    window.gtag('config', config.measurementId, {
      send_page_view: false,
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
    });
    script('radar-stats', 'https://www.googletagmanager.com/gtag/js?id=' + config.measurementId);
  }
  if (canAdvertise)
    script(
      'radar-display',
      'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + config.adClient
    );
}
export function consent(on) {
  write('consent', on ? 'yes' : 'no');
  if (on) activate();
  else if (canMeasure) window['ga-disable-' + config.measurementId] = true;
}
// No free-form inputs, page fragments, external destination URLs, promo codes or local records.
export function measure(action, placement, offer = '', returning = false) {
  const allowed = new Set([
    'home',
    'events',
    'shop',
    'apps',
    'me',
    'details',
    'compare',
    'guide',
    'header',
    'footer',
    'calendar',
    'topics',
    'result',
    'return',
  ]);
  if (!allowed.has(placement)) return;
  const detail = {
    placement,
    offer: /^[a-z0-9_-]{1,32}$/i.test(offer) ? offer : '',
    returning_week: returning ? 'yes' : 'no',
  };
  document.dispatchEvent(new CustomEvent('radar:action', { detail: { action, ...detail } }));
  if (canMeasure && read('consent', '') === 'yes' && window.gtag) {
    window.gtag('event', action, {
      ...detail,
      page_location: location.origin + location.pathname,
      page_referrer: '',
      page_title: '백수 생존 쌀먹 레이더',
    });
  }
}
export function ad(name) {
  const id = config.adSlots[name];
  if (!canAdvertise || !/^\d{8,12}$/.test(id) || read('consent', '') !== 'yes') return '';
  return (
    '<aside class="adSlot"><small>광고</small><ins class="adsbygoogle" style="display:block" data-ad-client="' +
    config.adClient +
    '" data-ad-slot="' +
    id +
    '" data-ad-format="auto" data-full-width-responsive="true"></ins></aside>'
  );
}
export function mountAds() {
  document.querySelectorAll('.adsbygoogle:not([data-requested])').forEach((node) => {
    node.dataset.requested = '1';
    try {
      (window.adsbygoogle = window.adsbygoogle || []).push({});
    } catch {
      node.closest('aside').hidden = true;
    }
  });
}
