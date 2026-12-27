/** On a button that opens a menu: the name of that menu. */
export const EARLY_OPEN_ATTRIBUTE = 'data-early-open';
export type EarlyMenu = 'currency' | 'menu';

type EarlyWindow = Window & { __foxesEarlyOpen?: string | null; __foxesMenusReady?: boolean };

/**
 * The menu buttons are on the page before the page's own code is. A tap made in that gap
 * used to be ignored for good (#3300). This runs inside the page itself and remembers the
 * last such tap, so the menu opens as soon as the code arrives. It stops once it has.
 */
export const EARLY_TAPS_SCRIPT = `(function(d,w){d.addEventListener('click',function(e){
if(w.__foxesMenusReady)return;
var b=e.target&&e.target.closest&&e.target.closest('[${EARLY_OPEN_ATTRIBUTE}]');
if(!b)return;var n=b.getAttribute('${EARLY_OPEN_ATTRIBUTE}');
w.__foxesEarlyOpen=w.__foxesEarlyOpen===n?null:n;
},true)})(document,window)`;

/** Called when the header's code arrives: the menu to open now, if one was tapped before. */
export function takeEarlyMenu(): EarlyMenu | null {
  const w = window as EarlyWindow;
  const name = w.__foxesEarlyOpen;
  w.__foxesEarlyOpen = null;
  w.__foxesMenusReady = true;
  return name === 'currency' || name === 'menu' ? name : null;
}
