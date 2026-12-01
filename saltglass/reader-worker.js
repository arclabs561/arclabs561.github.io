import {initSync, extract, inspect, set_register} from './engine/pkg/saltglass_reader.js?v=anno3';

function analyze({text,reader,vessels,experiment,readers}) {
  const read = (text,id=reader) => JSON.parse(extract(text,id,vessels));
  if(experiment==='compare') {
    return {experiment,readers:Object.fromEntries(readers.map(id=>[id,read(text,id)]))};
  }
  if(experiment==='mentions') return {experiment,entities:read(text)};
  const value=inspect(text,reader,vessels,experiment);
  if(experiment==='brat'||experiment==='conll') return {experiment,manifest:value};
  return experiment==='redact'?{experiment,redacted:value}:{experiment,groups:JSON.parse(value)};
}

self.onmessage = async ({data}) => {
  try {
    if(data.module)initSync({module:data.module});
    // Hulls etched into the player's register are read by every reader in this worker too.
    set_register(JSON.stringify(data.etched ?? []));
    const status=status=>self.postMessage({status});
    // The context drum reads with the trained CRF table, verified before it is installed here.
    const drum=data.reader==='crf' || data.experiment==='compare' && data.readers?.includes('crf');
    if(drum && !['tide','neural'].includes(data.experiment)){
      const {fitTable}=await import('./classical-tables.js?v=anno3');
      await fitTable('trained_crf',status);
    }
    if(data.experiment==='tide'){
      const {compareTides}=await import('./tide-comparator.js?v=anno3');
      const report=await compareTides(data.text,status);
      self.postMessage({report});
    }else if(data.experiment==='neural'){
      const {survey}=await import('./neural-reader.js?v=bi1');
      const report=await survey(data.text,data.labels,data.threshold,status,data.consent===true);
      let baseline=null;
      try { baseline=JSON.parse(extract(data.text,data.reader,data.vessels)); } catch {}
      self.postMessage({report:{...report,experiment:'neural',baseline,baseline_reader:data.reader}});
    }else self.postMessage({report:analyze(data)});
  } catch (error) {
    self.postMessage({error:String(error?.message ?? error)});
  }
};
