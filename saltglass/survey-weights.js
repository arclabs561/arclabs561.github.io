// Turns the survey checkpoint as published (a PyTorch zip of F32 tensors) into one F16
// safetensors buffer for Anno's GLiNERBiCandle. Runs in the survey worker; the tensor list
// comes from the checkpoint's own pickle record, read by the survey WebAssembly module.

// The entries of a stored (uncompressed) zip archive: name -> {start, size}.
export function zipEntries(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let eocd = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
    if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('The survey checkpoint is not a zip archive.');
  let count = view.getUint16(eocd + 10, true);
  let directory = view.getUint32(eocd + 16, true);
  const locator = eocd - 20;
  if (locator >= 0 && view.getUint32(locator, true) === 0x07064b50) {
    const record = Number(view.getBigUint64(locator + 8, true));
    if (view.getUint32(record, true) === 0x06064b50) {
      count = Number(view.getBigUint64(record + 32, true));
      directory = Number(view.getBigUint64(record + 48, true));
    }
  }
  const names = new TextDecoder();
  const entries = new Map();
  let at = directory;
  for (let n = 0; n < count; n++) {
    if (view.getUint32(at, true) !== 0x02014b50) throw new Error('Damaged checkpoint directory.');
    const method = view.getUint16(at + 10, true);
    let size = view.getUint32(at + 24, true);
    const nameLength = view.getUint16(at + 28, true), extraLength = view.getUint16(at + 30, true);
    const commentLength = view.getUint16(at + 32, true);
    let local = view.getUint32(at + 42, true);
    const name = names.decode(bytes.subarray(at + 46, at + 46 + nameLength));
    // A zip64 extra field carries the sizes and offset that did not fit in 32 bits, in order.
    for (let e = at + 46 + nameLength; e < at + 46 + nameLength + extraLength;) {
      const id = view.getUint16(e, true), length = view.getUint16(e + 2, true);
      if (id === 1) {
        let field = e + 4;
        if (size === 0xffffffff) { size = Number(view.getBigUint64(field, true)); field += 8; }
        if (view.getUint32(at + 20, true) === 0xffffffff) field += 8;
        if (local === 0xffffffff) local = Number(view.getBigUint64(field, true));
      }
      e += 4 + length;
    }
    if (method !== 0) throw new Error('Compressed checkpoint entries are not supported.');
    if (view.getUint32(local, true) !== 0x04034b50) throw new Error('Damaged checkpoint entry.');
    const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    entries.set(name, {start, size});
    at += 46 + nameLength + extraLength + commentLength;
  }
  return entries;
}

// IEEE binary32 bits to binary16 bits, rounding to nearest even (as the half crate does).
function halfBits(bits) {
  const sign = (bits >>> 16) & 0x8000;
  const exponent = (bits >>> 23) & 0xff;
  const mantissa = bits & 0x7fffff;
  if (exponent === 0xff) return mantissa ? sign | 0x7e00 | (mantissa >>> 13) : sign | 0x7c00;
  const half = exponent - 127 + 15;
  if (half >= 0x1f) return sign | 0x7c00;
  if (half <= 0) {
    if (14 - half > 24) return sign;
    const full = mantissa | 0x800000;
    const shift = 14 - half;
    let value = full >>> shift;
    const round = 1 << (shift - 1);
    if ((full & round) && (full & (3 * round - 1))) value++;
    return sign | value;
  }
  const value = sign | (half << 10) | (mantissa >>> 13);
  return (mantissa & 0x1000) && (mantissa & 0x2fff) ? value + 1 : value;
}

const BYTES = {F32: 4, F16: 2, BF16: 2, F64: 8, I64: 8, U32: 4, U8: 1};

// Build an F16 safetensors buffer from a PyTorch zip and the tensor index from its pickle.
// Keys are written in sorted order, so the same checkpoint always gives the same bytes.
export function toF16Safetensors(bytes, entries, index) {
  const tensors = [...index].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  const header = {};
  let offset = 0;
  const plan = [];
  for (const t of tensors) {
    if (!(t.dtype in BYTES)) throw new Error('Unsupported tensor type ' + t.dtype + '.');
    const count = t.shape.reduce((a, b) => a * b, 1);
    const dtype = t.dtype === 'F32' ? 'F16' : t.dtype;
    const size = count * BYTES[dtype];
    const entry = entries.get(t.storage);
    if (!entry) throw new Error('Missing storage for ' + t.name + '.');
    const from = entry.start + t.offset * BYTES[t.dtype];
    if (t.offset * BYTES[t.dtype] + count * BYTES[t.dtype] > entry.size) throw new Error('Short storage for ' + t.name + '.');
    header[t.name] = {dtype, shape: t.shape, data_offsets: [offset, offset + size]};
    plan.push({from, count, dtype: t.dtype, to: offset, size});
    offset += size;
  }
  let json = new TextEncoder().encode(JSON.stringify(header));
  const padded = Math.ceil(json.length / 8) * 8;
  const out = new Uint8Array(8 + padded + offset);
  new DataView(out.buffer).setBigUint64(0, BigInt(padded), true);
  out.set(json, 8);
  out.fill(0x20, 8 + json.length, 8 + padded);
  const base = 8 + padded;
  for (const p of plan) {
    if (p.dtype !== 'F32') { out.set(bytes.subarray(p.from, p.from + p.size), base + p.to); continue; }
    const source = (bytes.byteOffset + p.from) % 4 === 0
      ? new Uint32Array(bytes.buffer, bytes.byteOffset + p.from, p.count)
      : new Uint32Array(bytes.slice(p.from, p.from + p.count * 4).buffer);
    const target = new Uint16Array(out.buffer, base + p.to, p.count);
    for (let i = 0; i < p.count; i++) target[i] = halfBits(source[i]);
  }
  return out;
}
