// Only opened from the tide bench. The posted text stays in the worker.
import {extract} from './engine/pkg/saltglass_reader.js?v=anno3';
import {classicalRelease, fitTable} from './classical-tables.js?v=anno3';

export async function compareTides(text, status) {
  if (!text.trim()) throw new Error('Write a tide notice before pulling the tape.');
  const release = await classicalRelease();
  const readings = [];
  for (const [id, table] of Object.entries(release.tables)) {
    const source = await fitTable(id, status);
    const start = performance.now();
    const entities = JSON.parse(extract(text, id, false));
    readings.push({reader:id, name:table.name, entities, inference_ms:performance.now()-start,
      path:table.path, bytes:table.bytes, sha256:table.sha256, source});
  }
  return {experiment:'tide', repository:release.repository, revision:release.revision, readings};
}
