/* Preloaded into a fetch script (node --import). WC_STUB is { "<url part>": [response, ...] }:
   each call takes the next response and the last one repeats. A response is a JSON body, or
   { "status": 429 } for an error. An unexpected URL throws, so tests never reach the network. */
/** @type {Record<string, any[]>} */
const stub = JSON.parse(process.env.WC_STUB || '{}');
Object.assign(globalThis, { fetch: async url => {
  const key = Object.keys(stub).find(k => String(url).includes(k));
  if(!key) throw new Error(`unstubbed request: ${url}`);
  const list = stub[key] ?? [], r = list.length > 1 ? list.shift() : list[0];
  return typeof r?.status === 'number' ? new Response('stubbed failure', { status: r.status }) : Response.json(r);
} });
