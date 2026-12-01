// The Survey Receiver: Anno's GLiNERBiCandle in its own WebAssembly module, loaded only after
// an explicit, agreed survey from the lab. Every file comes from a pinned Hugging Face revision
// and is checked against model-weights.json before use. The weights come as a published F16
// safetensors copy (or, if the record points at the upstream F32 PyTorch checkpoint, the worker
// converts that once); the cached copy is checked against its recorded digest each time it is read.
import initSurvey, {pth_index, Receiver} from './engine/survey-pkg/saltglass_survey.js?v=bi1';
import {zipEntries, toF16Safetensors} from './survey-weights.js?v=bi1';

const CACHE = 'saltglass-survey-v2';
let record, receiver, wasm, channels = {key: '', value: null, ms: 0}, loadStats = null;

async function manifest() {
  if (record) return record;
  const response = await fetch(new URL('./model-weights.json?v=bi2', import.meta.url));
  if (!response.ok) throw new Error('Could not read the survey cartridge record.');
  record = (await response.json()).survey;
  return record;
}

const hubUrl = file => 'https://huggingface.co/' + file.repository + '/resolve/' + file.revision + '/' + file.path;
const hex = digest => Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
async function matches(bytes, file) {
  return bytes.byteLength === file.bytes && hex(await crypto.subtle.digest('SHA-256', bytes)) === file.sha256;
}
async function openCache() { try { return await caches.open(CACHE); } catch { return null; } }

// A cached copy is used only if it still matches its record; a stale copy is deleted.
async function fromCache(cache, key, file) {
  try {
    const hit = await cache?.match(key);
    if (!hit) return null;
    const bytes = new Uint8Array(await hit.arrayBuffer());
    if (await matches(bytes, file)) return bytes;
    await cache.delete(key);
  } catch {}
  return null;
}

async function download(file, status, label) {
  let response;
  try { response = await fetch(hubUrl(file), {cache: 'no-store'}); }
  catch { throw new Error('The Glinnery cartridge did not arrive. Check the connection and run the survey again.'); }
  if (!response.ok) throw new Error('The Glinnery cartridge did not arrive (' + response.status + '). Run the survey again later.');
  const bytes = new Uint8Array(file.bytes);
  const stream = response.body.getReader();
  let received = 0, shown = -1;
  const total = Math.round(file.bytes / 1e6);
  while (true) {
    const {value, done} = await stream.read();
    if (done) break;
    if (received + value.length > file.bytes) throw new Error('The cartridge is longer than its record. Run the survey again.');
    bytes.set(value, received);
    received += value.length;
    const mb = Math.floor(received / 1e6);
    if (label && mb >= shown + 5) { status('Receiving ' + label + ' · ' + mb + ' / ' + total + ' MB'); shown = mb; }
  }
  if (received !== file.bytes) throw new Error('The cartridge arrived incomplete. Run the survey again.');
  if (!await matches(bytes, file)) throw new Error('The cartridge failed its checksum. Run the survey again to fetch a fresh copy.');
  return bytes;
}

async function smallFile(cache, file) {
  const key = hubUrl(file);
  const cached = await fromCache(cache, key, file);
  if (cached) return cached;
  const bytes = await download(file);
  try { await cache?.put(key, new Response(bytes)); } catch {}
  return bytes;
}

// Whether the converted weights are already in this browser (so no download is needed).
export async function surveyCached() {
  const survey = await manifest();
  const cache = await openCache();
  try { return Boolean(await cache?.match(new URL(survey.converted.cache_key, import.meta.url).href)); } catch { return false; }
}

async function convertedWeights(cache, survey, status, consent) {
  const key = new URL(survey.converted.cache_key, import.meta.url).href;
  status('Opening the survey cartridge…');
  const cached = await fromCache(cache, key, survey.converted);
  if (cached) return {bytes: cached, source: 'verified browser cache'};
  if (!consent) throw new Error('The survey cartridge is not aboard. Agree to the download to fetch it.');
  const source = survey.files.weights;
  if (source.dtype === 'F16') {
    // The published half-precision copy: verified against the same record as a local conversion.
    const bytes = await download(source, status, 'cartridge');
    if (!await matches(bytes, survey.converted))
      throw new Error('The cartridge did not match its record. Run the survey again.');
    try { await cache?.put(key, new Response(bytes)); } catch {}
    return {bytes, source: 'verified download (F16)'};
  }
  let raw = await download(source, status, 'cartridge');
  status('Converting the cartridge to half precision…');
  const entries = zipEntries(raw);
  const pickle = [...entries.keys()].find(name => name.endsWith('/data.pkl'));
  if (!pickle) throw new Error('The survey cartridge has no tensor record.');
  const {start, size} = entries.get(pickle);
  const index = JSON.parse(pth_index(raw.subarray(start, start + size), pickle.slice(0, -'/data.pkl'.length)));
  let bytes = toF16Safetensors(raw, entries, index);
  raw = null;
  if (!await matches(bytes, survey.converted))
    throw new Error('The converted cartridge did not match its record. Run the survey again.');
  try { await cache?.put(key, new Response(bytes)); } catch {}
  return {bytes, source: 'verified download, converted to F16'};
}

async function openReceiver(status, consent) {
  const survey = await manifest();
  const started = performance.now();
  const memory = self.navigator?.deviceMemory;
  if (memory && memory < survey.min_device_memory_gb)
    throw new Error('This browser reports ' + memory + ' GB of memory. The receiver needs at least ' + survey.min_device_memory_gb + ' GB to load.');
  wasm = await initSurvey({module_or_path: new URL('./engine/survey-pkg/saltglass_survey_bg.wasm?v=bi1', import.meta.url)});
  const cache = await openCache();
  const [config, tokenizer, labelTokenizer] = await Promise.all(
    ['config', 'tokenizer', 'label_tokenizer'].map(id => smallFile(cache, survey.files[id])));
  const weights = await convertedWeights(cache, survey, status, consent);
  status('Seating the receiver…');
  const seat = performance.now();
  receiver = new Receiver(config, tokenizer, labelTokenizer, weights.bytes);
  loadStats = {weights_source: weights.source, weights_bytes: weights.bytes.byteLength,
    seat_ms: Math.round(performance.now() - seat), open_ms: Math.round(performance.now() - started)};
}

export async function survey(text, labels, threshold, status, consent = false) {
  if (![0.5, 0.7, 0.85].includes(threshold)) throw new Error('Choose a supported score cutoff.');
  if (!text.trim()) throw new Error('Enter a passage for the survey.');
  if (Array.from(text).length > 1200) throw new Error('Choose a passage of up to 1,200 characters.');
  if (!labels.length || labels.length > 8 || labels.some(label => Array.from(label).length > 40))
    throw new Error('Enter one to eight comma-separated labels, up to 40 characters each.');
  const start = performance.now();
  const opened = !receiver;
  if (!receiver) await openReceiver(status, consent);
  // The listening words are encoded once and reused until the operator changes them.
  const key = JSON.stringify(labels);
  if (channels.key !== key) {
    status('Tuning to ' + labels.join(', ') + '…');
    const tune = performance.now();
    channels.value?.free();
    channels = {key, value: receiver.encode(key), ms: Math.round(performance.now() - tune)};
  }
  status('Scanning…');
  const scan = performance.now();
  const entities = JSON.parse(receiver.extract(text, channels.value, threshold));
  const survey = await manifest();
  return {entities, labels, reader: survey.reader, model: survey.files.weights.repository,
    revision: survey.files.weights.revision, label_encoder: survey.files.label_tokenizer.repository,
    weights_sha256: survey.files.weights.sha256, converted_sha256: survey.converted.sha256,
    anno_revision: survey.anno_revision, offsets: 'unicode_scalar', threshold,
    label_encode_ms: channels.ms, scan_ms: Math.round(performance.now() - scan),
    total_ms: Math.round(performance.now() - start), opened_this_scan: opened, ...loadStats,
    wasm_memory_bytes: wasm.memory.buffer.byteLength};
}
