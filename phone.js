// Room at the top and the bottom of an iPhone inside the Claude app. Taken from Lesson Planner (homeBar), where it was fitted to a real iPhone 12.
// Claude's page can start below the clock and lose its end; a finger's place on the screen tells where it starts.
const Phone = (() => {
  const CLOCK = { 812: 50, 844: 47, 896: 48, 926: 47, 852: 59, 932: 59, 874: 62, 956: 62 }, hidden = { top: 0, end: 0, touch: 0 };
  let sizeSeen = 0, at = null, deep = false, dropped = 0;
  const load = k => { try { const v = localStorage.getItem(k); return v == null ? null : Math.min(140, Math.max(0, +v || 0)); } catch { return null; } };
  const save = (k, n) => { try { localStorage.setItem(k, n); } catch { /* until the app is closed */ } };
  let lifted = load('visor-lift'); dropped = load('visor-drop') || 0; let sank = 0;
  const ios = () => +(/OS (\d+)_/.exec(navigator.userAgent)?.[1] || 99);
  const inside = window.top !== window;            // on its own (installed copy) the browser's own safe areas are right
  function fit() {
    sizeSeen = innerHeight; const tall = Math.max(screen.width, screen.height), gap = tall - innerHeight, strip = CLOCK[tall] || 55;
    const phone = inside && (/iPhone/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1 && Math.min(screen.width, screen.height) < 500)) && tall >= 780 && innerHeight > innerWidth;
    const set = (k, n) => { const v = Math.round(n) + 'px', s = document.documentElement.style; if (s.getPropertyValue(k) !== v) s.setProperty(k, v); };
    const old = phone && !!navigator.standalone && ios() < 26 && innerHeight >= tall - strip - 4;
    set('--home', phone && gap < 165 ? 34 : 0); set('--roof', phone && !old ? Math.max(gap < 85 ? 14 : 0, hidden.top) : 0);
    const auto = !phone ? 0 : old ? Math.min(strip, Math.max(0, deep ? (at ?? 96) + innerHeight - tall : (at ?? strip) + innerHeight - (tall - strip))) : Math.max(hidden.end, hidden.touch, gap >= -4 && gap < strip - 4 ? strip - gap : 0);
    set('--drop', dropped); sank = phone ? lifted ?? auto : inside ? 0 : lifted ?? 0; set('--sink', sank);
  }
  const feel = ev => {
    const t = ev.touches[0]; if (!t || ev.touches.length > 1 || (visualViewport && Math.abs(visualViewport.scale - 1) > .01)) return;
    const start = Math.round(t.screenY - t.clientY), n = start + innerHeight - Math.max(screen.width, screen.height), lost = start > 0 && start < 200 && n > 3 && n < 120 ? n : 0; if (start < -4 || start > 200) return;
    if (start > 80) deep = true;
    if (Math.abs(lost - hidden.touch) > 2 || sizeSeen !== innerHeight || at == null || Math.abs(start - at) > 2) { hidden.touch = lost; at = start; fit(); }
  };
  addEventListener('touchstart', feel, { passive: true });
  if (window.IntersectionObserver) {
    const e = document.createElement('div'); e.setAttribute('aria-hidden', 'true'); e.style.cssText = 'position:fixed;inset:0;pointer-events:none;visibility:hidden;z-index:-1'; document.body.append(e);
    const eye = new IntersectionObserver(([x]) => { if (!x.isIntersecting || document.activeElement?.matches('input')) return; const a = x.boundingClientRect, b = x.intersectionRect, cut = n => n > 3 && n < 120 ? n : 0; hidden.top = cut(b.top - a.top); hidden.end = cut(a.bottom - b.bottom); fit(); }, { threshold: Array.from({ length: 101 }, (_, n) => n / 100) }); eye.observe(e);
  }
  fit(); for (const k of ['resize', 'pageshow']) addEventListener(k, fit); visualViewport?.addEventListener('resize', fit); document.addEventListener('visibilitychange', fit);
  return {
    drop: n => { dropped = Math.min(140, Math.max(0, dropped + n)); save('visor-drop', dropped); fit(); },
    lift: n => { lifted = Math.min(120, Math.max(0, Math.round(sank + n))); save('visor-lift', lifted); fit(); },
  };
})();
