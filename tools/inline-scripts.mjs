/* The app lives in one HTML file, which neither ESLint nor tsc can read. This
   blanks out everything except our own inline <script>, keeping every newline
   and column, so a reported line:column is the real position in index.html. */

/** Inlined third-party bundles start with this kind of banner; they are not ours to check. */
const VENDORED = /^\/\*[^*]*\(\s*(?:world-atlas[^)]*|[^)]*)inlined/;

/** @param {string} html */
export function appScriptOnly(html){
  const blank = (/** @type {string} */ s) => s.replace(/[^\n\r]/g, ' ');
  let out = '', last = 0, found = 0;
  for(const m of html.matchAll(/<script>([\s\S]*?)<\/script>/g)){
    const body = m[1] ?? '';
    if(VENDORED.test(body)) continue;
    const start = m.index + '<script>'.length;
    out += blank(html.slice(last, start)) + body;
    last = start + body.length;
    found++;
  }
  if(!found) throw new Error('No first-party inline <script> found: the checks would silently pass on nothing');
  return out + blank(html.slice(last));
}
