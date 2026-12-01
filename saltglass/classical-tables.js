// Trained CRF and HMM tables from the pinned Anno classical release. Each table is checked
// against model-weights.json before it is installed in the calling page's or worker's Anno
// WebAssembly instance; a cached copy is re-checked and replaced if it no longer matches.
import {install_table, has_table} from './engine/pkg/saltglass_reader.js?v=anno3';

let release;
export async function classicalRelease() {
  if (!release) {
    const response = await fetch(new URL('./model-weights.json?v=bi1', import.meta.url));
    if (!response.ok) throw new Error('Could not read the cartridge record.');
    release = (await response.json()).classical;
  }
  return release;
}

async function verified(bytes, table) {
  if (bytes.byteLength !== table.bytes) return false;
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return Array.from(digest, value => value.toString(16).padStart(2, '0')).join('') === table.sha256;
}

// Install one table ('trained_crf' or 'trained_hmm') in this instance. Returns where it came from.
export async function fitTable(id, status = () => {}) {
  if (has_table(id)) return 'worker memory';
  const {repository, revision, tables} = await classicalRelease();
  const table = tables[id];
  const url = 'https://huggingface.co/' + repository + '/resolve/' + revision + '/' + table.path;
  let cache, cached;
  try {
    cache = await caches.open('saltglass-classical-v1');
    cached = await cache.match(url);
  } catch {}
  let bytes, source;
  if (cached) {
    const candidate = new Uint8Array(await cached.arrayBuffer());
    if (await verified(candidate, table)) {
      bytes = candidate;
      source = 'verified browser cache';
    } else {
      try { await cache.delete(url); } catch {}
    }
  }
  if (!bytes) {
    status('Receiving ' + table.name + ' table · ' + table.bytes.toLocaleString() + ' bytes…');
    let response;
    try { response = await fetch(url, {cache:'no-store'}); } catch {}
    if (!response?.ok) throw new Error('Could not receive the ' + table.name + ' table. Try again.');
    bytes = new Uint8Array(await response.arrayBuffer());
    if (!await verified(bytes, table)) throw new Error(table.name + ' table failed its checksum. Try again.');
    try { await cache?.put(url, new Response(bytes)); } catch {}
    source = 'verified download';
  }
  install_table(id, bytes);
  return source;
}
