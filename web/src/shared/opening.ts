/**
 * The silk opening plays once per visit. These plain values are used by the server (a tiny
 * script in <head> that hides the opening before the first paint if it already played)
 * and by the browser (which records that it played).
 */
export const OPENING_KEY = "dr-opened";

/** Run before paint (inline in <head>): hides the opening overlay if it already played in this browser session. */
export const OPENING_GATE_SCRIPT = `try{if(sessionStorage.getItem('${OPENING_KEY}')||matchMedia('(prefers-reduced-motion: reduce)').matches){document.documentElement.classList.add('dr-skip-opening')}else{document.documentElement.classList.add('dr-locked')}}catch(e){}`;
