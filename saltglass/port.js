import init, {extract, inspect, set_register, has_table} from './engine/pkg/saltglass_reader.js?v=anno3';
import {fitTable} from './classical-tables.js?v=anno3';
import {paintCourseChart,chartRouteAt,chartZooms,runCrossing} from './piloting.js?v=fix4';

const $ = selector => document.querySelector(selector);
const log = "From the landing field at Saltglass Reach you can usually see two moons. For the third, stand on the mail shed step and look through the gap in the cliffs. Iona Vale chalked the spot for visitors. She renews the mark whenever it rains.\n\nVale captains the Shearwater for the Brackwater Packet Company. This morning she brought the company’s new tide tables over from Low Bell, along with one passenger. The tables say the mail road stays dry until noon. The passenger walked in at eleven with his boots full of water.";
const dispatch = 'Iona Vale brought the Shearwater in from Low Bell for the Brackwater Packet Company. Landed at the west berth: one passenger, one case of tide tables. Outward mail held for the eleven o’clock sounding.';
let arrivalCopy = dispatch;
const portHistory = 'At low water, the mail road runs straight across the salt. At high water, its white posts mark the channel to the west berth. The Brackwater Packet Company pays the lighthouse keeper out of the road tolls.';
const berthNews = {
  open: 'The tide table gives the mail cart until noon. A passenger walked in at eleven and is drying his socks on the radio. The clerk has put the dispatch on the board.',
  accepted: 'Captain Vale has the Shearwater facing out. The clerk has laid both notices on the counter with an ink bottle on each corner. The passenger has drawn a wet line across yesterday’s table with one finger.',
  loaded: 'The mail is aboard the Shearwater. Captain Vale is on the bridge with the corrected sounding and wants the west channel. Nobody has sounded the old cut this morning, and she would like to keep it that way. The passenger has gone aboard for the return in his stockinged feet.',
  delivered: 'A wire from Low Bell hangs from the nail where the tide table used to be: “mail received. one pair socks left on your radio. kindly send by next packet. low bell”'
};
const routes = {
  west: {
    name: 'West channel',
    track: 'Saltglass Reach · West buoy · Low Bell',
    sounding: 'Notice 42 sends the Shearwater by the west channel.',
    underway: 'The lamps carry the Shearwater past the west bar with a fathom to spare. Low Bell answers on the landing frequency.',
    arrival: 'The mail clerk meets the Shearwater at the quay. The bags make the afternoon sorting.',
    reply: '“You’ve caught the outgoing sacks. Wait here while I get your receipt stamped.”'
  },
  cut: {
    name: 'Old cut',
    track: 'Saltglass Reach · Cut buoy · Low Bell',
    sounding: 'Notice 42 gives no sounding for the old cut.',
    underway: 'The old cut shoals before the turn. Vale calls the soundings from the bow while you back the Shearwater off the bar and follow the lamps around it.',
    arrival: 'The Shearwater comes in after the afternoon sorting. The clerk signs for the bags and puts them aside for the morning.',
    reply: '“The mail cart’s gone. I’ll keep your bags dry and put them on the first run tomorrow.”'
  }
};
const flightPositions=['approach','crossing','returning'];
// The day the whole game takes place on, as the window strips and the chart print it.
const GAME_DATE='15 May 2026';
// Every outfit stands for one Anno capability: [name, atlas cell, copy, {name, doc}]. The doc
// path is in the Anno repository at the revision the engine is built from, and is linked from
// the outfit's bench window.
const ANNO_REVISION='74f5898fd766d4d77c80a0843fc995fa7102d85a';
function anno(name,doc){
  const [path,anchor]=doc.split('#');
  return {name,doc:'https://github.com/arclabs561/anno/'+(path.endsWith('/')?'tree':'blob')+'/'+ANNO_REVISION+'/'+path.replace(/\/$/,'')+(anchor?'#'+anchor:'')};
}
const catalog = {
  vessels: ['Vessel Register', 0, 'A short stack of milky glass discs on a chrome axle, one disc for every hull licensed at Low Bell, with a crank to turn them and one red lamp. Seat it in the reader and the clerk can enter the Shearwater as a vessel on an incoming slip. A visiting ship waits until someone etches a disc for her.', anno('LexiconNER','crates/anno/src/backends/lexicon.rs')],
  neural: ['Survey Receiver', 1, 'The GLiN-2, the only dish in the Reach that finds names no register ever listed. Tell it what kinds of names to hunt and it hunts them: a chrome dish of cut crystal on a gunmetal yoke, crackling violet at the focus while it listens. Proved on four hundred live mail runs before the Glinnery let it out of the shed. Crews call it expensive. They are right.', anno('GLiNERBiCandle (GLiNER bi-edge v2.0)','crates/anno/src/backends/gliner_bi_candle/')],
  tide: ['Tide Comparator', 2, 'A black enamel box with two cream tape reels and one nickel read head between them. Where the readings part company the deck splits the tape, leaving the clerk two entries to settle by hand. Both reels can agree on a bad reading.', anno('Trained CRF and HMM (WikiANN)','docs/BACKENDS.md#classical-no-feature-gate')],
  pilot: ['Harbor Pilot', 3, 'A blackened steel sighting arm with one teal stripe, over a chrome arc. Standard on the Low Bell packets. The pilot checks the port index first, then the mail office patterns, and settles a familiar signature even when the rest of the wire is garbled.', anno('StackedNER (register, then patterns)','crates/anno/src/backends/stacked/mod.rs')],
  crf: ['Context Drum', 4, 'A black drum ribbed in old ivory, with chrome end caps and a small blue readout. It weighs a word against the words on either side, which is why clerks keep the whole sentence on file. It often reads a name a word too long.', anno('CrfNER (trained, WikiANN)','crates/anno/src/backends/crf/mod.rs')],
  registry: ['Port Gazetteer', 5, 'A fan of thin glass plates on a chrome pivot, one plate for every name on the port list, lit blue from inside. Captain Vale was issued a second plate under her surname after the packet office tired of sending her mail back unsigned.', anno('LexiconNER registry','crates/anno/src/backends/lexicon.rs')],
  heuristic: ['Wire Sorter', 6, 'A bolted grey block with three glass insulators that glow orange when a wire comes through. It takes its bearings from capitals and nearby words, and gives a fair account of a typed wire. The relay at Low Bell sends everything in lower case.', anno('HeuristicNER','docs/BACKENDS.md#patterns-heuristics-and-composed-models')],
  patterns: ['Mail Shutter', 7, 'A chrome housing around a smoked iris with a hot pink core. The mail office uses it to pick dates and addresses out of incoming wires, and closes the blades over them when the clerk copies a wire for the public board.', anno('RegexNER + PII redaction','crates/anno/src/pii.rs')],
  officer: ['Watch Officer', 8, 'A hinged gunmetal arm holding a long stylus with a red tip. It draws a pencil line from "she" back to the name it means, working from the page alone. Right more often than a tired clerk and wrong more often than a careful one.', anno('Pronoun mentions (MentionRankingCoref) + SimpleCorefResolver','crates/anno/src/backends/coref/mention_ranking/mod.rs')],
  etcher: ['Etching Pen', 9, 'A matte black engraver with chrome cuffs and a red tip that throws sparks. Cuts a new disc for the Vessel Register from a name you have seen with your own eyes. Etch carefully; the glass does not forgive.', anno('Lexicon insert (LexiconNER)','crates/anno/src/backends/lexicon.rs')],
  namesake: ['Namesake Desk', 10, 'A gunmetal card cabinet with a chrome magnifier on an arm. It keeps Fox Cut the channel apart from Mara Fox the signer, which saves the mail office a great deal of apology.', anno('Coalescing and entity linking','crates/anno/src/coalesce/')],
  plotter: ['Chart Plotter', 11, 'A slanted dark glass plate with one green phosphor coastline and two knobs. Besides the buoys, it draws a fine line between names that belong together: this captain, that packet, the port she sails for.', anno('Relation extraction','crates/anno/src/backends/inference/relation_extraction.rs')],
  tideclock: ['Tide Clock', 12, 'A heavy chrome chronometer with a single slender hand. It reads every date and hour in a wire and sets them against the tide table. Packet captains set their excuses by it.', anno('RegexNER dates and times','docs/BACKENDS.md')],
  foglamp: ['Fog Lamp', 13, 'A blackened searchlight with a teal stripe and a fat amber lens in a chrome rim. Low Bell builds them for the relay wires, which arrive in lower case and fog alike; the lamp finds a name whether or not anyone bothered with the capitals.', anno('Case-insensitive LexiconNER','docs/BACKENDS.md')],
  sounding: ['Sounding Line', 14, 'A small blackened winch, steel line, and a glass plummet that glows cyan as it drops. Lower it beside any reading and it tells you how deep the clerk\u2019s own record goes, and how far your instruments fell short of it.', anno('Exact-match scoring (site engine, not anno-eval)','crates/anno-eval/')],
  mast: ['Signal Mast', 15, 'A thin dark lattice with one red beacon at the top. It hears the Low Bell operator from the west bar and matches a name on one port\u2019s wire to the same person on the other\u2019s, so Captain Vale is not two captains. The operator still answers in lower case.', anno('Cross-document identity','crates/anno/src/coalesce/')],
  mailhold: ['Mail Hold', 16, 'Racks of gunmetal mail canisters with white stencil rings, four tons each. More bags means more slips read on a single crossing. The packet office pays by the bag and has never asked about the socks.', anno('Batch reading','docs/BACKENDS.md')],
  ballast: ['Brine Ballast', 17, 'A blackened tank with one oxblood band and an amber sight glass full of salt-pan brine. It steadies the readings: an instrument that is sure of everything learns to say how sure.', anno('Calibration and thresholds','crates/anno-eval/src/eval/threshold_analysis.rs')],
  spares: ['Spare Lenses', 18, 'Five rose crystal blanks, ground and proof-marked at the Glinnery, in a blue-chrome case. Carry them and the dish re-seats from your own locker instead of ours. Buy the full case: Lantern Shoal is a long sail when the dish goes dark.', anno('Site cache, not Anno','docs/BACKENDS.md')],
  plating: ['Press Plates', 19, 'Raw steel printing plates hung on a chain, one edition of a notice to each, the top plate striped for the press floor. Lay two side by side and the names that came and went between printings stand out at once.', anno('Publication edition comparison','crates/anno/src/publication.rs')],
  warrant: ['Registry Warrant', 20, 'A white card under a red seal from the Soundings Office. It lets the bearer etch new hulls into a vessel register. The clerk issues one to any pilot whose filings hold up, and takes it back from any pilot whose do not.', anno('Lexicon insert (LexiconNER)','crates/anno/src/backends/lexicon.rs')],
  survey: ['Survey License', 21, 'A frosted card with the Proof Eye in its corner, issued on the Low Bell quay. The Glinnery sells to licensed strangers and nobody else; this card says the mail desk will vouch for you. Lose it and the Glinnery will remember.', anno('GLiNERBiCandle','crates/anno/src/backends/gliner_bi_candle/')]
};
// Trade terms. Each maker sells its line at one port, so each port's Outfitter carries only
// its own; an outfit already aboard is listed everywhere so it can be sold. Prices in credits, mass
// in tons, max is how many one hull can carry. The reader slot and the auxiliary socket keep their
// own rules (one fitted, no charge); everything else is counted in state.gear.
const makers = {
  works:{name:'Saltglass works',port:'saltglass'}, soundings:{name:'Soundings Office',port:'saltglass'},
  yards:{name:'Low Bell yards',port:'low-bell'}, glinnery:{name:'The Glinnery',port:'low-bell'}
};
const licenseNames = {warrant:'Registry Warrant', survey:'Survey License'};
const term=(maker,price=0,mass=0,max=1,more={})=>({maker,price,mass,max,...more});
const outfits = {
  vessels:term('works'), neural:term('glinnery',4800,1,1,{license:'survey'}), tide:term('soundings'),
  pilot:term('yards'), crf:term('soundings'), registry:term('works'), heuristic:term('yards'), patterns:term('works'),
  officer:term('yards',900,1), etcher:term('soundings',450,0,1,{license:'warrant',register:true}), namesake:term('soundings',1400,2),
  plotter:term('works',600,1), tideclock:term('works',250,0), foglamp:term('yards',300,1,2), sounding:term('yards',150,1),
  mast:term('yards',700,1), mailhold:term('works',800,3,3,{space:4}), ballast:term('yards',200,2,2),
  spares:term('glinnery',120,0,5,{license:'survey'}), plating:term('yards',500,2,4),
  // Licenses are issued, not sold: listed once held, never bought or sold at the counter.
  warrant:term('soundings',0,0,1,{issued:'warrant'}), survey:term('glinnery',0,0,1,{issued:'survey'})
};
const HULL_NAME=/^\p{L}[\p{L} '’-]{1,39}$/u;
const SHIP_SPACE=12, STARTING_CREDITS=1850, PAYOUTS={notice:1200, mail:2500};
const readers = ['pilot','crf','registry','heuristic','patterns'];
// Outfit art atlases. Each is one uniform grid in row-major order; catalog[id][1] is the cell
// index in both. ATLAS holds the grid icons and the rail's fitted-reader icon (4 columns by 6 rows
// of 40x32, the slot size, each cut from the finished 200 px picture); PREVIEWS holds the Outfitter's
// 200x200 pictures (4 by 6). Both are built at their final size and dithered to 15-bit colour.
// Cells 0-7 are the reader outfits; cells 8-19 hold further outfits and 20-21 the two license cards, listed in
// assets/provenance.json. The stylesheet fits each sprite to its slot at the cell's aspect ratio.
const ATLAS = {src:'assets/catalog.webp?v=art11', columns:4, rows:6, cell:[40,32]};
const PREVIEWS = {src:'assets/previews.webp?v=art11', columns:4, rows:6, cell:[200,200]};
for(const [prefix,atlas] of [['atlas',ATLAS],['preview',PREVIEWS]]){
  const style=document.documentElement.style;
  style.setProperty('--'+prefix,'url("'+atlas.src+'")');
  style.setProperty('--'+prefix+'-columns',atlas.columns);
  style.setProperty('--'+prefix+'-rows',atlas.rows);
  style.setProperty('--'+prefix+'-cell-w',atlas.cell[0]);
  style.setProperty('--'+prefix+'-cell-h',atlas.cell[1]);
  // The pictures are dithered at their final size; keep their pixels square instead of smearing them.
  style.setProperty('--'+prefix+'-render','pixelated');
}
const benchCards = {
  pilot: ['Bridge crossfeed','Patterns only','Crossfeed','Iona Vale at Low Bell. Mail iona@example.org.'],
  crf: ['Context drum','Landing log','Sounding','Iona Vale chalked a mark on the step for visitors.','🌙 Iona Vale sounded the west berth.'],
  registry: ['Alias index','Full signature','Surname only','Iona Vale reached Low Bell.','Vale reached Low Bell.'],
  heuristic: ['Wire receiver','Typescript','Low Bell relay','Dr. Oren Quill arrived at Saltglass Reach.','dr. oren quill arrived at saltglass reach.'],
  patterns: ['Mail shutter','Incoming wire','Public copy','Send the May 12, 2026 sounding to iona@example.org.'],
  vessels: ['West berth slip','Register out','Register in',dispatch]
};
// What each outfit without a working bench yet will check, in one plain sentence.
const benchChecks = {
  officer:'Checks which name each “she” or “he” points back to, and marks the ones it cannot settle.',
  etcher:'Adds a hull you name to the Vessel Register, so the next slip reads her as a vessel.',
  namesake:'Checks whether two mentions of one name are the same person, place or ship.',
  plotter:'Draws the relations between the names on a slip: who sails for whom, and to which port.',
  tideclock:'Picks out every date and hour on a slip.',
  foglamp:'Reads the names on a wire typed all in lower case.',
  sounding:'Scores the fitted reader against the clerk’s own marked copy of the same slip.',
  mast:'Matches a name on one port’s wire to the same person on the other’s.',
  mailhold:'Reads a whole bag of slips in one pass.',
  ballast:'Shows how sure the reader is of each name, and where to set the cutoff.',
  spares:'Keeps the survey cartridge in your own stores, so it loads without another trip to Lantern Shoal.',
  plating:'Lays two editions of a notice side by side and lists the names that came and went.'
};
let benchSide=0, useNotice=false;
let readerFailed=false;
const key = 'anno.saltglass.v1';
let saved;
try { saved = JSON.parse(localStorage.getItem(key)); } catch {}
const state = {
  reader: readers.includes(saved?.reader) ? saved.reader : 'pilot',
  vessels: saved?.vessels === true,
  mission: ['accepted','loaded','delivered'].includes(saved?.mission) ? saved.mission : 'open',
  notice: saved?.notice==='amended'?'amended':'posted',
  amendment: readers.includes(saved?.amendment)?saved.amendment:null,
  filing: saved?.filing?.notice==='42' && Array.isArray(saved.filing.entities) ? saved.filing : null,
  receipt: saved?.receipt===true,
  sample: log,
  position: ['saltglass','choose','low-bell',...flightPositions].includes(saved?.position)
    ? saved.position : saved?.away === true ? 'approach' : 'saltglass',
  route: Object.hasOwn(routes,saved?.route) ? saved.route : null,
  flight: flightPositions.includes(saved?.position) ? saved.flight : null,
  // Added after the first saves: read defensively, and an older save starts with the purse.
  // Underway with the course cleared from the chart: the rail reads No Course until it is plotted again.
  navOff: saved?.navOff===true && flightPositions.includes(saved?.position),
  // The yard that built the hull; it sets the rail's skin. 'saltglass' or 'glinnery'.
  hull_maker: saved?.hull_maker==='glinnery'?'glinnery':'saltglass',
  credits: Number.isFinite(saved?.credits) && saved.credits>=0 ? Math.floor(saved.credits) : STARTING_CREDITS,
  paid: {notice:saved?.paid?.notice===true, mail:saved?.paid?.mail===true},
  licenses: {warrant:saved?.licenses?.warrant===true, survey:saved?.licenses?.survey===true},
  // Hulls the player has etched into the vessel register (added later; read defensively).
  etched: Array.isArray(saved?.etched) ? [...new Set(saved.etched.filter(name=>typeof name==='string' && HULL_NAME.test(name.trim())).map(name=>name.trim()))].slice(0,32) : [],
  gear: Object.fromEntries(Object.keys(outfits).filter(stocked).map(id=>[id,saved?.gear?.[id]])
    .filter(([,n])=>Number.isInteger(n) && n>0).map(([id,n])=>[id,Math.min(n,outfits[id].max)]))
};
if(state.position==='choose' && state.mission!=='loaded' ||
   state.position==='crossing' && (state.mission!=='loaded' || !state.route) ||
   ['low-bell','returning'].includes(state.position) && (state.mission!=='delivered' || !state.route)){
  state.position='saltglass';
}
settle();
let screen = 'log', selected = state.reader, ready = false, labResult = null;
let crossing;
let experiment = 'mentions';
let surveyCutoff=0.5;
let surveyLabels='person, vessel, place, organization';
let surveyConsent=false, surveyManifest=null;
async function surveyRecord(){
  surveyManifest ??= fetch(new URL('./model-weights.json?v=bi2',import.meta.url)).then(r=>{if(!r.ok)throw new Error('Could not read the survey cartridge record.');return r.json();}).then(d=>d.survey);
  return surveyManifest;
}
async function surveyAboard(record){
  try { return Boolean(await (await caches.open('saltglass-survey-v2')).match(new URL(record.converted.cache_key,import.meta.url).href)); } catch { return false; }
}
const notices = {
  posted: {number:'41', text:'14 May 2026 · Soundings Office forecast for 15 May. Mail road passable until noon. Hold the Shearwater at Saltglass Reach for the Low Bell carts.'},
  amended: {number:'42', text:'15 May 2026 · 11:00. 🌙 Iona Vale sounded the west berth. She found two feet of water over the mail road. Load the bags here and send the Shearwater to Low Bell by the west channel.'}
};
const experiments = {
  neural:['Neural survey (GLiNER Bi)','🌙 Iona Vale brought the Petrel in from Low Bell for the Brackwater Packet Company. She tied up at the west berth before noon, and the Shearwater waited for the tide.'],
  tide:['Tide comparator (CRF and HMM)','🌙 Low Bell, third watch. Captain Iona Vale of the Brackwater Packet Company took the Shearwater through Fox Cut. At Saltglass Reach, Mara Fox signed for the tide book. Her receipt lists one missing page.'],
  mentions:['Mentions', log],
  compare:['Compare readers', '🌙 Iona Vale reached Low Bell. Contact iona@example.org on May 12, 2026.'],
  links:['Linked mentions', 'Iona Vale sailed to Low Bell. Iona Vale returned to Saltglass Reach.'],
  relations:['Relation candidates', 'Iona Vale works for the Brackwater Packet Company. The company keeps its office in Low Bell.'],
  brat:['Standoff manifest (.ann)', '🌙 Iona Vale reached Low Bell.'],
  conll:['Token manifest (BIO)', 'Iona Vale reached Low Bell.'],
  redact:['Redact contacts', 'Wire the Soundings Office clerk, Mara Fox, at mara@soundings.example, or Captain Vale at iona@brackwater.example.']
};
// Outfits counted in state.gear: everything but the reader slot, the socket and the tide bench.
function stocked(id){return !['vessels','tide',...readers].includes(id);}
// Filing notice 42 and landing the mail at Low Bell each pay once and grant a license. Checked on
// every save, so whichever code moves the mission along, the purse follows.
function settle(){
  const paid=[];
  if(state.filing?.notice==='42'){
    state.licenses.warrant=true;
    if(!state.paid.notice){state.paid.notice=true;state.credits+=PAYOUTS.notice;paid.push('Notice 42 filed · +'+credits(PAYOUTS.notice)+' · Registry Warrant');}
  }
  if(state.mission==='delivered'){
    state.licenses.survey=true;
    if(!state.paid.mail){state.paid.mail=true;state.credits+=PAYOUTS.mail;paid.push('Mail landed at Low Bell · +'+credits(PAYOUTS.mail)+' · Survey License');}
  }
  return paid;
}
// One dated ledger line for assistive technology whenever the purse or the licenses change.
function ledgerNews(line){
  const news=document.getElementById('purse-news');
  if(news)news.textContent='15 May · '+line+'. Credits: '+credits(state.credits)+'.';
}
function save() {
  const paid=settle();
  if(paid.length)ledgerNews(paid.join('. '));
  const {sample,...progress}=state;
  try { localStorage.setItem(key,JSON.stringify(progress)); } catch {}
}
function el(tag,text,cls) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (cls) node.className = cls;
  return node;
}
// Hail portraits. Each picture is decoded before any slot shows it; until then, or if the file
// never arrives, its slots stay hidden and the text simply runs the full width.
const PORTRAITS={vale:'assets/portrait-vale.webp?v=art11',clerk:'assets/portrait-clerk.webp?v=art11',quay:'assets/portrait-quay.webp?v=art11',glinnery:'assets/portrait-glinnery.webp?v=art11'};
const PORTRAIT_NAMES={vale:'Captain Iona Vale',clerk:'The Soundings Office clerk',quay:'The Low Bell quay master',glinnery:'A Glinnery proving officer'};
const portraitReady={};
function showPortraitSlots(){
  for(const slot of document.querySelectorAll('img.portrait[data-portrait]')){
    const src=portraitReady[slot.dataset.portrait];
    // A window already open keeps its layout until it is next opened.
    if(!src || !slot.hidden || slot.closest('dialog')?.open)continue;
    slot.src=src;slot.hidden=false;
  }
}
for(const [id,path] of Object.entries(PORTRAITS)){
  const image=new Image();
  image.src=new URL('./'+path+'?v=hail1',import.meta.url).href;
  image.decode().then(()=>{portraitReady[id]=image.src;showPortraitSlots();},()=>{});
}
document.addEventListener('close',showPortraitSlots,true);
// A small portrait for text that one person speaks, or nothing while the picture is not ready.
function portrait(id,size='small'){
  if(!portraitReady[id])return null;
  const image=el('img',undefined,'portrait '+size);
  image.src=portraitReady[id];image.alt=PORTRAIT_NAMES[id];image.width=image.height=size==='small'?48:96;
  return image;
}
function action(name,fn) { const node=el('button',name); node.onclick=fn; return node; }
function read(text,reader=state.reader,vessels=state.vessels) {
  // The Context Drum reads with the trained CRF table; until it is aboard the drum is blank.
  if(reader==='crf' && !drumReady()){if(drumState==='idle')fitDrum();return [];}
  return JSON.parse(extract(text,reader,vessels));
}
// The Context Drum's table: fetched from the pinned Anno release, verified, then installed in
// this page's reader. Started when the drum is fitted or benched.
let drumState='idle';
function drumReady(){return ready && has_table('trained_crf');}
function fitDrum(){
  if(!ready || drumState==='loading' || drumReady())return;
  drumState='loading';
  $('#signal').textContent='Anno WebAssembly · Context Drum, receiving its trained table…';
  fitTable('trained_crf').then(()=>{
    drumState='ready';
    $('#signal').textContent='Anno WebAssembly · Context Drum, trained table verified';
  },()=>{
    drumState='failed';
    $('#signal').textContent='Anno WebAssembly · Context Drum table did not arrive. Fit the drum again to retry.';
  }).finally(()=>{draw();if($('#outfitter').open)shop();});
}
// Keep the page's vessel register in step with the hulls etched into it.
function syncRegister(){if(ready)state.etched=JSON.parse(set_register(JSON.stringify(state.etched)));}
function category(label) {
  return ({PER:'person',PERSON:'person',ORG:'organization',ORGANIZATION:'organization',
    LOC:'place',LOCATION:'place',GPE:'place',VESSEL:'vessel'})[label.toUpperCase()] || label.toLowerCase();
}
// A name the clerk needs but no fitted reader marked: shown pencilled (dashed underline), never
// exported. Returns the spans with the unread name added, or the spans unchanged.
function pencilUnread(text,spans,word,kind){
  if(spans.some(e=>category(e.label)===kind))return spans;
  const at=text.indexOf(word);
  if(at<0)return spans;
  const start=Array.from(text.slice(0,at)).length, end=start+Array.from(word).length;
  if(spans.some(e=>e.start<end && start<e.end))return spans;
  return [...spans,{text:word,start,end,label:'unread',unread:true}];
}
// pick, when given, is called with the span after a mark is chosen (the clerk's pencil).
function annotated(text,entities,compact=false,showEntry=false,pick=null) {
  const part=el('div'); const detail=el('output',undefined,'span-detail'); const chars=Array.from(text);
  let paragraph=el('p'), cursor=0;
  part.append(paragraph);
  function plain(string) {
    string.split('\n\n').forEach((piece,i)=>{
      if(i) {paragraph=el('p');part.append(paragraph);}
      paragraph.append(piece);
    });
  }
  // Nested entities still appear in the JSON export. Draw the longest span first.
  for(const e of [...entities].sort((a,b)=>a.start-b.start || b.end-a.end)) {
    if(e.start<cursor || e.end>chars.length || e.end<=e.start) continue;
    plain(chars.slice(cursor,e.start).join(''));
    const type=category(e.label);
    if(e.unread && !pick){
      const pencilled=el('span',chars.slice(e.start,e.end).join(''),'unread');
      pencilled.title='Unread: no fitted reader has an entry for this name';
      pencilled.append(el('span',' (unread)','visually-hidden'));
      paragraph.append(pencilled);cursor=e.end;continue;
    }
    const mark=el('mark',chars.slice(e.start,e.end).join(''),type);
    const reveal=()=>{
      part.querySelector('[aria-pressed="true"]')?.setAttribute('aria-pressed','false');
      mark.setAttribute('aria-pressed','true');
      detail.textContent=compact?e.text+': '+type:e.text+': '+type+', characters '+e.start+' to '+e.end+(Number.isFinite(e.score)?', model score '+e.score.toFixed(2):'');
      if(showEntry && e.source){
        const book=e.rule==='lexicon:Saltglass port registry'
          ? (type==='vessel'?'Vessel Register':'Port Gazetteer')
          : e.source;
        detail.append(el('small','Filed by '+book));
      }
      pick?.(e);
    };
    mark.setAttribute('aria-pressed','false');mark.tabIndex=0;mark.setAttribute('role','button');mark.onclick=reveal;
    mark.onkeydown=event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();reveal();}};
    mark.title=type;mark.setAttribute('aria-label',mark.textContent+', '+type);
    paragraph.append(mark);cursor=e.end;
  }
  plain(chars.slice(cursor).join(''));
  const legend=el('div');
  for(const t of new Set(entities.map(e=>category(e.label)))) legend.append(el('span',t,'key '+t+(t==='unread'?' unread':'')));
  part.append(legend,detail);
  return part;
}
let readerModule;
let labWorker = null;
let pending = false;

function cancelAnalysis() {
  if(pending){
    labWorker.terminate();
    labWorker=null;
    pending=false;
  }
}

function showTideTape(result,text,report){
  const spans=new Map();
  for(const reading of report.readings){
    for(const entity of reading.entities){
      const key=entity.start+'-'+entity.end;
      if(!spans.has(key))spans.set(key,{...entity,labels:{}});
      spans.get(key).labels[reading.reader]=entity.label;
    }
  }
  const rows=[...spans.values()].sort((a,b)=>a.start-b.start || b.end-a.end);
  const tape=el('table',undefined,'tide-tape');
  const header=tape.createTHead().insertRow();
  for(const title of ['Marked span',...report.readings.map(r=>r.name)]){
    const th=el('th',title);th.scope='col';header.append(th);
  }
  const body=tape.createTBody();
  let differences=0;
  for(const span of rows){
    const tr=body.insertRow();
    const marks=report.readings.map(r=>span.labels[r.reader]);
    if(marks[0]!==marks[1]){differences++;tr.className='split-reading';}
    const name=el('th',span.text);name.scope='row';
    name.append(el('small','['+span.start+', '+span.end+')'));tr.append(name);
    for(const mark of marks)tr.append(el('td',mark?category(mark):'—',mark?category(mark):''));
  }
  if(rows.length){
    const caption=tape.createCaption();caption.textContent='Comparison tape: '+differences+' split '+(differences===1?'reading':'readings');
    result.append(tape,el('p','— means the head left that character range unmarked.','small'));
  }else result.append(el('p','Blank tape. Neither head marked a name in this dispatch.'));
  for(const r of report.readings){
    const strip=el('details');
    const timing=r.inference_ms<0.1?'<0.1':r.inference_ms.toFixed(1);
    strip.append(el('summary',r.name+' Tape: '+r.entities.length+' marks in '+timing+' ms'),annotated(text,r.entities));
    result.append(strip);
  }
  const source=el('a','Cartridge record '+report.revision.slice(0,8));source.href='https://huggingface.co/'+report.repository+'/tree/'+report.revision;
  source.target='_blank';source.rel='noopener';result.append(source);
}

function showAnalysis(result,text,report){
  result.replaceChildren();
  if(report.experiment==='tide'){
    showTideTape(result,text,report);
  } else if(report.entities){
    const summary=report.experiment==='neural'?'GLiNER Bi: '+report.entities.length+(report.entities.length===1?' return':' returns')+' in '+report.scan_ms+' ms':report.entities.length+' mentions';
    result.append(el('p',summary,'small'),annotated(text,report.entities,false,true));
    if(report.experiment==='neural'){
      const log=[(report.opened_this_scan?'Seated from '+report.weights_source+' in '+(report.open_ms/1000).toFixed(1)+' s. ':'')+'Listening words tuned in '+report.label_encode_ms+' ms.'];
      result.append(el('p',log.join(' '),'small'));
    }
    if(report.baseline && catalog[report.baseline_reader]){
      const comparison=el('details');
      comparison.append(el('summary','Compare '+catalog[report.baseline_reader][0]+': '+report.baseline.length+' returns'),annotated(text,report.baseline));
      result.append(comparison);
    }
  } else if(report.readers){
    showReaderComparison(result,text,report.readers);
  } else if('manifest' in report){
    result.append(el('pre',report.manifest || 'No records in this manifest.','manifest'));
  } else if(report.experiment==='redact'){
    result.append(el('p','Pattern-based redaction. Review before sharing.','small'),el('p',report.redacted));
  } else {
    const links=report.experiment==='links';
    result.append(el('p',links?'Rule-based links among detected mentions':'Heuristic candidates: founded, works for, located in','small'));
    if(!report.groups.length){
      result.append(el('p',links?'No repeated mentions linked.':'No matching relation found.'));
      if(state.reader!=='registry'){
        const refit=action('Fit Port Gazetteer and Rerun',()=>{
          state.reader='registry';labResult=null;save();draw(true);focusTitle();
          $('#signal').textContent='Anno WebAssembly · '+catalog.registry[0];
        });
        refit.className='row';result.append(refit);
      }
    }
    for(const row of report.groups){
      result.append(el('p',links?row.map(m=>m.text+' ['+m.start+', '+m.end+')').join(' ↔ '):[row.head,row.predicate,row.tail].join(' → ')));
    }
  }
}

function showReaderComparison(result,text,readings){
  const byRange=new Map();
  for(const [reader,entities] of Object.entries(readings)){
    for(const span of entities){
      const key=span.start+'-'+span.end;
      if(!byRange.has(key))byRange.set(key,{span,labels:new Map()});
      const labels=byRange.get(key).labels;
      if(!labels.has(reader))labels.set(reader,new Set());
      labels.get(reader).add(category(span.label));
    }
  }
  const rows=[...byRange.values()].sort((a,b)=>a.span.start-b.span.start || b.span.end-a.span.end);
  const source=el('details',undefined,'comparison-source');
  source.append(el('summary','Source Passage'),el('p',text));
  result.append(source);
  if(!rows.length){result.append(el('p','None of the five readers marked this passage.'));return;}
  const tape=el('table',undefined,'reader-tape');
  tape.createCaption().textContent='Reader results by character range';
  const header=tape.createTHead().insertRow();
  for(const title of ['Marked span','Readings']){
    const th=el('th',title);th.scope='col';header.append(th);
  }
  const body=tape.createTBody();
  for(const {span,labels} of rows){
    const row=body.insertRow();
    const name=el('th',span.text);name.scope='row';
    name.append(el('small','['+span.start+', '+span.end+')'));row.append(name);
    const groups=new Map();
    for(const reader of Object.keys(readings)){
      const label=[...(labels.get(reader) ?? [])].sort().join(' / ') || 'Unmarked';
      if(!groups.has(label))groups.set(label,[]);
      groups.get(label).push(catalog[reader][0]);
    }
    const cell=row.insertCell();
    if(groups.size>1)row.className='split-reading';
    for(const [label,names] of groups){
      const line=el('div',undefined,'comparison-reading');
      line.append(el('strong',label,label),el('span',names.join(', ')));cell.append(line);
    }
  }
  result.append(tape,el('p','Each row compares the same character range. Unmarked means that reader left the range unmarked.','small'));
}
// Window footers carry every action, on the metal; the black wells hold only text,
// fields and list rows.
function command(name,fn,label){
  const node=action(name,fn);
  if(label)node.setAttribute('aria-label',label);
  $('#service-commands').append(node);
  return node;
}
function labelLine(list,name,value){
  const dd=el('dd');dd.append(value);
  list.append(el('dt',name),dd);
}
let amending=false, slipDraft='';
let pencilStep=null, pencilNote='';
function arrivalSlip(entities){
  const sheet=el('section',undefined,'ledger-sheet');
  if(amending){
    const label=el('label','Clerk’s copy for this visit:');label.htmlFor='arrival-copy';
    const input=el('textarea');input.id=label.htmlFor;input.rows=4;input.maxLength=480;
    input.required=true;input.value=slipDraft;
    const file=command('File Slip',()=>{
      if(!input.value.trim())return;
      arrivalCopy=input.value;amending=false;draw();$('#amend-slip').focus();
    },'Read amended slip');
    const enable=()=>{slipDraft=input.value;file.disabled=!input.value.trim();};
    input.oninput=enable;enable();
    if(arrivalCopy!==dispatch)command('Use Original',()=>{input.value=dispatch;enable();input.focus();});
    command('Cancel',()=>{amending=false;draw();$('#amend-slip').focus();});
    sheet.append(label,input);
    return sheet;
  }
  const name=arrivalCopy===dispatch?'Arrivals, west berth:':'Clerk’s copy, west berth:';
  sheet.append(el('p',name,'label'),annotated(arrivalCopy,pencilUnread(arrivalCopy,entities,'Shearwater','vessel'),true,true));
  return sheet;
}

function registerLines(text, fitted, current){
  const lines=el('dl',undefined,'label-lines');
  lines.id='register-comparison';
  const hull=current.find(row=>category(row.label)==='vessel');
  labelLine(lines,'Vessel Register:',hull?hull.text+', registered vessel':(arrivalCopy===dispatch?'Shearwater, not on the register':'Not on the register'));
  for(const installed of [false,true]){
    const reading=installed===fitted?current:read(text,'pilot',installed);
    const vessels=reading.filter(row=>category(row.label)==='vessel');
    const result=el('span');
    if(vessels.length===0)result.textContent='No vessel detected';
    for(const vessel of vessels){
      result.append(el('strong',vessel.text),' at characters '+vessel.start+' to '+vessel.end);
    }
    labelLine(lines,installed?'Register in:':'Register out:',result);
  }
  labelLine(lines,'Reader:','Harbor Pilot, register '+(fitted?'fitted':'out'));
  return lines;
}

function watchLedger(){
  const ledger=el('details',undefined,'watch-ledger');
  ledger.append(el('summary','Trace the Captain'));
  ledger.ontoggle=()=>{
    if(!ledger.open || ledger.children.length>1)return;
    const rows=read(log);
    const record=el('ol');
    const officer=owned('officer')>0;
    let chain=[], watch=null;
    try {
      if(state.reader!=='crf' || drumReady()){
        chain=JSON.parse(inspect(log,state.reader,state.vessels,'links'));
        // The Watch Officer runs Anno's pronoun detector beside the fitted reader and links
        // each she or he back through the resolver, or leaves it unsettled.
        if(officer)watch=JSON.parse(inspect(log,state.reader,state.vessels,'watch'));
      }
    } catch {}
    const lines=[];
    for(const e of rows.filter(e=>category(e.label)==='person')){
      const linked=chain.find(g=>g.some(m=>m.start===e.start && m.end===e.end));
      lines.push([e.start,e.text+': '+(linked?'linked to '+linked.filter(m=>m.start!==e.start).map(m=>m.text).join(', '):'detected as person')]);
    }
    for(const p of watch?.pronouns ?? []){
      lines.push([p.pronoun.start,p.pronoun.text+' ['+p.pronoun.start+', '+p.pronoun.end+'): '+(p.status==='linked'?'Watch Officer links to '+p.antecedent.text+' ['+p.antecedent.start+', '+p.antecedent.end+')':'unsettled')]);
    }
    for(const [,line] of lines.sort((a,b)=>a[0]-b[0]))record.append(el('li',line));
    ledger.append(annotated(log,rows),record);
    if(!officer)ledger.append(el('p','Pronouns are not traced. A Watch Officer from the Low Bell yards draws each “she” back to a name.','small'));
    else if(watch)ledger.append(el('p','Watch Officer: Anno’s pronoun detector and rule-based resolver, read from the page alone. Check its lines against your own.','small'));
  };
  return ledger;
}
// Port ledger, Reader lab and Dispatch Board open as a fixed window over the port, so the
// docked window itself never changes size.
const service=$('#service');
let serviceClosing=false, serviceOrigin=null;
function showService(open){
  if(open && !service.open){
    serviceOrigin=document.activeElement;
    service.showModal();
  }else if(!open && service.open){
    serviceClosing=true;
    service.close();
  }
}
service.addEventListener('close',()=>{
  // The close event is queued; skip it when draw() closed the window or has reopened it since.
  if(serviceClosing || service.open){serviceClosing=false;return;}
  screen='log';amending=false;draw();
  const origin=serviceOrigin?.isConnected && !serviceOrigin.closest('dialog')?serviceOrigin:$('#heading');
  serviceOrigin=null;origin.focus();
});
$('#landing-tab').onclick=()=>service.close();
function focusTitle(){(service.open?$('#service-title'):$('#heading')).focus();}
function draw(rerun=false) {
  cancelAnalysis();
  const content=$('#content');content.replaceChildren();
  const landing=$('#landing-copy');landing.replaceChildren();
  const docked=state.position==='saltglass';
  const atLowBell=state.position==='low-bell';
  $('#port').hidden=!docked;
  $('#low-bell-port').hidden=!atLowBell;
  $('#orbit').hidden=docked || atLowBell;
  const contact=$('#berth-contact');
  const underway=flightPositions.includes(state.position);
  contact.disabled=!docked;
  contact.hidden=underway;
  $('#target-contact').hidden=!underway;
  contact.setAttribute('aria-label',docked?'No Target, open the west berth ledger':'No Target');
  // One line, read like an item and a count: the reader, then the register when it is aboard. While
  // the Survey Receiver is the lab's reader it takes the line, with the spare lenses it carries.
  const surveying=experiment==='neural' && owned('neural')>0;
  const lenses=owned('spares');
  $('#ship-reader').textContent=surveying?'Survey Receiver'+(lenses?' · '+lenses+(lenses===1?' Lens':' Lenses'):'')
    :catalog[state.reader][0]+(state.vessels?' · Register':'');
  const circuits=[['#reader-line',ready,'Reader online','Reader offline'],['#register-line',state.vessels,'Register fitted','Register out']];
  for(const [id,active,on,off] of circuits){
    const line=$(id);line.dataset.active=String(active);line.textContent=active?on:off;line.title=line.textContent;
  }
  $('#port-fix').textContent=underway && state.navOff?'No Course':{
    saltglass:'West berth',approach:'Saltglass approach',choose:'Bound for Low Bell',
    crossing:routes[state.route]?.name,'low-bell':'Low Bell Quay',returning:'Bound for Saltglass'
  }[state.position];
  // The mail bags are a dispatch, carried as Special cargo; the hold itself stays empty.
  $('#ship-cargo').textContent='Empty';
  $('#ship-special').textContent=state.mission==='loaded'?'Low Bell mail':'None';
  $('#ship-free').textContent=tons(freeSpace());
  $('#ship-credits').textContent=credits(state.credits).replace(/ cr$/,'');
  const held=Object.keys(licenseNames).filter(id=>state.licenses[id]);
  $('#license-line').hidden=!held.length;
  // Terse like the rest of the rail: the full name alone, the short names together.
  $('#ship-licenses').textContent=held.length===1?licenseNames[held[0]]:held.map(id=>({warrant:'Warrant',survey:'Survey'})[id]).join(', ');
  $('#ship-rail').dataset.skin=railSkin();
  $('#ship-rail').dataset.docked=String(docked || atLowBell);
  $('#ship-rail').dataset.outbound=String(underway);
  // The third bar is the speed gauge. Docked, it reads empty instead of disappearing.
  if(!underway){
    const gauge=$('#velocity-line');
    gauge.textContent='Speed: docked';gauge.style.setProperty('--velocity','0%');
  }
  if(!docked)showService(false);
  if(atLowBell){
    const vista=$('#lowbell-vista');
    if(!vista.hasAttribute('src'))vista.src='assets/low-bell.webp?v=art11';
    const result=routes[state.route];
    $('#quay-outcome').textContent=result.arrival;
    $('#quay-dialog-copy').textContent=result.arrival;
    $('#quay-dialog-line').textContent=result.reply;
    $('#quay-export').disabled=!ready;
    return;
  }
  if(!docked){
    drawFlight();
    return;
  }
  const titles={ledger:'Port Ledger',lab:'Reader Lab',board:'Dispatch Board'};
  if(screen!=='log')$('#service-title').textContent=titles[screen];
  service.dataset.screen=screen;
  $('#service-commands').replaceChildren();
  document.querySelectorAll('[data-screen]').forEach(b=>b.setAttribute('aria-current',String(b.dataset.screen===screen)));
  showService(screen!=='log');
  $('#export').onclick=exportPortLog;
  const dispatchAvailable=['accepted','loaded'].includes(state.mission) || state.receipt;
  $('#export').disabled=!ready || (screen==='board' && !dispatchAvailable);
  const formatLabel = {brat:'Save .ann',conll:'Save BIO'};
  // Footer labels stay short so the capsules keep one width; the accessible name says what is saved.
  $('#export').textContent=(screen==='lab' && formatLabel[experiment])||'Export';
  $('#export').setAttribute('aria-label',screen==='board'?(state.receipt?'Export receipt':'Export dispatch'):(screen==='lab' && formatLabel[experiment])||'Export log');
  $('#landing-tab').textContent=screen==='board'?'Leave':'Done';
  if(screen==='log'){
    landing.append(el('p',portHistory,'port-prose'),el('p',berthNews[state.mission],'port-prose'));
  }
  if(screen==='ledger'){
    const entities=ready?read(arrivalCopy,'pilot',state.vessels):[];
    content.append(arrivalSlip(entities));
    if(!amending){
      if(ready)content.append(registerLines(arrivalCopy,state.vessels,entities),watchLedger());
      else content.append(el('p','Vessel Register: '+(readerFailed?'reader unavailable.':'reader starting.'),'small'));
      const amend=command('Amend',()=>{amending=true;slipDraft=arrivalCopy;draw();$('#arrival-copy').focus();},'Amend slip');
      amend.id='amend-slip';amend.disabled=!ready;
      const compare=command('Compare',()=>{
        state.sample=arrivalCopy;experiment='compare';labResult=null;screen='lab';
        draw(true);focusTitle();
      },'Compare readers on this slip');
      compare.id='compare-slip';compare.disabled=!ready;
    }
  }
  if(screen==='lab') {
    const input=el('textarea');input.id='sample';input.rows=5;input.maxLength=6000;input.value=state.sample;
    const readerName=state.reader==='pilot'?'Harbor Pilot (register, then patterns)':state.reader==='crf'?'Context Drum (trained CRF)':catalog[state.reader][0];
    const caption=el('label','Passage:');caption.htmlFor=input.id;
    const result=el('div',undefined,'lab-result');result.setAttribute('aria-live','polite');
    const exporter=$('#export');
    const neural=experiment==='neural', tide=experiment==='tide';
    const externalBench=neural || tide;
    const reset=()=>{
      cancelAnalysis();labResult=null;result.replaceChildren();
      scan.disabled=!ready;exporter.disabled=!ready || externalBench;stop.hidden=true;scan.hidden=false;
    };
    const run=(download=false,consent=surveyConsent)=>{
      if(pending)return;
      const text=input.value;
      // The survey downloads its cartridge only after the player agrees to the size.
      if(neural && !labResult && !consent && !download){askSurvey(text);return;}
      if(labResult){
        if(download)saveReport(labResult,text);
        else showAnalysis(result,text,labResult);
        return;
      }
      const fail=message=>{
        cancelAnalysis();
        result.textContent=message;
        scan.disabled=false;exporter.disabled=externalBench;stop.hidden=true;scan.hidden=false;
        if(neural && /out of memory|memory allocation|memory\.grow|unreachable|reports [\d.]+ GB/i.test(message)){
          const useFitted=action('Read with '+catalog[state.reader][0],()=>{
            experiment='mentions';
            draw(true);
            focusTitle();
          });
          useFitted.className='row';
          const room=/reports [\d.]+ GB/.test(message)?message:'The receiver ran out of room in this browser before it could seat the cartridge.';
          result.replaceChildren(el('p',room),el('p','The dish stays on its bracket. Your passage was not sent anywhere.','small'),useFitted);
        }
      };
      try {
        const module = labWorker ? undefined : readerModule;
        labWorker ??= new Worker(new URL('./reader-worker.js?v=anno3',import.meta.url),{type:'module'});
        const worker=labWorker;
        pending=true;scan.disabled=true;exporter.disabled=true;
        stop.hidden=false;scan.hidden=true;result.textContent=experiment==='neural'?'Opening survey receiver…':'Reading manifest…';
        worker.onmessage=({data})=>{
          if(worker!==labWorker || !pending)return;
          if(data.status){result.textContent=data.status;return;}
          stop.hidden=true;scan.hidden=false;
          if(data.error){fail(data.error);return;}
          pending=false;scan.disabled=false;exporter.disabled=false;
          labResult=data.report;
          showAnalysis(result,text,labResult);
          if(download)saveReport(labResult,text);
        };
        worker.onerror=()=>{
          if(worker===labWorker)fail('Reader interrupted. Run Anno to retry.');
        };
        worker.postMessage({module,text,experiment,threshold:surveyCutoff,labels:[...new Set(surveyLabels.split(',').map(s=>s.trim()).filter(Boolean))],reader:state.reader,vessels:state.vessels,readers,etched:state.etched,consent});
      } catch(error){fail(String(error));}
    };
    // Consent step: the size, the source and the memory the receiver needs, before any download.
    const askSurvey=async()=>{
      const record=await surveyRecord();
      const cached=await surveyAboard(record);
      if(cached){surveyConsent=true;run(false,true);return;}
      const memory=navigator.deviceMemory;
      result.replaceChildren();
      if(memory && memory<record.min_device_memory_gb){
        result.append(el('p','The Glinnery receiver needs at least '+record.min_device_memory_gb+' GB of memory to seat its cartridge. This browser reports '+memory+' GB, so the dish stays on its bracket.'));
        return;
      }
      const weights=record.files.weights, mb=n=>Math.round(n/1e6)+' MB';
      const officer=portrait('glinnery');
      if(officer)result.append(officer);
      result.append(
        el('p','The first survey brings the cartridge aboard: '+mb(weights.bytes)+' from Hugging Face ('+weights.repository+(weights.converted_from?', a half-precision copy of '+weights.converted_from.repository:'')+', and the '+record.files.label_tokenizer.repository+' label tokenizer, '+record.license+'), plus '+mb(record.files.tokenizer.bytes+record.files.config.bytes+record.files.label_tokenizer.bytes)+' of tokenizers. Every file is checked against its SHA-256 before use.'),
        el('p',(weights.dtype==='F16'?'The weights arrive at half precision and stay in this browser’s cache.':'The worker converts the weights to '+mb(record.converted.bytes)+' at half precision and keeps that copy in this browser’s cache.')+' Loading takes about 1 GB of memory'+(memory?' (this browser reports '+memory+' GB)':'')+'. Your passage stays here.','small'));
      scan.hidden=true;
      result.scrollIntoView({block:'nearest'});
      const agree=command('Download',()=>{surveyConsent=true;agree.remove();decline.remove();scan.hidden=false;run(false,true);},'Download the '+mb(weights.bytes)+' survey cartridge and run the survey');
      const decline=command('Not Now',()=>{agree.remove();decline.remove();scan.hidden=false;result.textContent='Survey not run. Nothing was downloaded.';scan.focus();});
      agree.focus();
    };
    input.oninput=()=>{state.sample=input.value;reset();};
    if(tide)$('#service-title').textContent='Tide Comparator';
    if(neural)$('#service-title').textContent='Survey Receiver';
    const scan=command(tide?'Pull Tape':neural?'Run Survey':'Run Anno',()=>run(),tide?'Pull comparison tape':neural?'Run local survey':undefined);
    scan.disabled=!ready;
    const stop=command('Cancel',()=>{reset();result.textContent='Scan canceled.';scan.focus();},'Cancel scan');stop.hidden=true;
    const example=command('Load Example',()=>{
      input.value=experiments[experiment][1]; input.oninput(); if(ready && !externalBench)run();
    });
    if(externalBench)exporter.disabled=!labResult || !ready;
    exporter.onclick=()=>run(true);
    const selector=el('select');
    selector.id='experiment';
    for(const [value,[name]] of Object.entries(experiments)){
      if(value==='neural' && !owned('neural') && experiment!=='neural')continue;
      const option=el('option',name);option.value=value;selector.append(option);
    }
    selector.value=experiment;
    selector.onchange=()=>{experiment=selector.value;labResult=null;draw();$('#experiment').focus();};
    const mode=el('label','Experiment: ');mode.append(selector);
    content.append(mode);
    // Every reader in the lab is Anno, compiled to WebAssembly; the plate says where it comes from.
    const source=el('p',undefined,'small');
    const anno=el('a','Anno');anno.href='https://github.com/arclabs561/anno';
    if(tide){
      caption.textContent='Dispatch copy:';
      content.append(el('p','The first pull loads 941 KiB of English WikiANN tables. Both heads read locally in Anno WebAssembly.','small'));
      source.append('Heads: trained CRF and HMM, from the ',anno,' classical release.');
    }else if(neural){
      caption.textContent='Survey passage, up to 1,200 characters:';
      const label=el('label','Scan for (comma-separated):');
      const tuning=el('input');tuning.value=surveyLabels;tuning.id='survey-labels';label.htmlFor=tuning.id;
      tuning.oninput=()=>{surveyLabels=tuning.value;reset();};
      const cutoff=el('label','Minimum score: ');
      const dial=el('select');dial.id='survey-cutoff';
      for(const value of [0.5,0.7,0.85]){
        const option=el('option',value.toFixed(2));option.value=value;dial.append(option);
      }
      dial.value=surveyCutoff;
      dial.onchange=()=>{surveyCutoff=Number(dial.value);reset();};
      cutoff.append(dial);
      content.append(label,tuning,cutoff,el('p','The first survey asks before it downloads 243 MB of weights from Hugging Face; the browser keeps a 122 MB half-precision copy. The listening words are tuned once and reused. Your passage stays in this browser.','small'));
      source.append('Receiver: GLiNERBiCandle (GLiNER bi-edge v2.0), run by ',anno,' in its own WebAssembly worker. Baseline: '+catalog[state.reader][0]+'.');
    }else{
      source.append('Reader: '+(experiment==='redact'?'contact patterns':readerName)+', run by ',anno,' in WebAssembly.');
    }
    content.append(caption,input,source,result);
    if(ready && (rerun || labResult)) run();
  }
  if(screen==='board') drawBoard(content);
}

// The rail wears the skin of the yard that built the hull. A #skin=glinnery hash previews the
// other skin without touching the save.
const RAIL_SKINS=['saltglass','glinnery'];
function railSkin(){
  const preview=new URLSearchParams(location.hash.slice(1)).get('skin');
  return RAIL_SKINS.includes(preview)?preview:state.hull_maker;
}
addEventListener('hashchange',()=>{$('#ship-rail').dataset.skin=railSkin();});

function sailTo(position,route=state.route){
  crossing?.stop();
  crossing=null;
  state.flight=null;
  state.navOff=false;
  state.position=position;
  state.route=route;
  save();
  draw();
  if(position==='saltglass')focusTitle();
  else $(position==='low-bell'?'#lowbell-heading':'#orbit-title').focus();
  if(position==='choose')openChart();
}

function leavePort(){
  sailTo(state.mission==='loaded'?'choose':'approach');
}

function drawFlight(){
  const {position,route}=state;
  const approach=position==='approach';
  const returning=position==='returning';
  const underway=flightPositions.includes(position);
  $('#orbit').dataset.underway=String(underway);
  // The helm orders show underway, and while plotting a course (Chart only); the pad only underway.
  $('#helm').hidden=!underway && position!=='choose';
  $('#helm .helm-pad').hidden=!underway;
  $('#land-ship').hidden=$('#abort-crossing').hidden=!underway;
  const field=$('#flight-field');
  field.hidden=!underway;
  if(underway && crossing)return;
  const title=$('#orbit-title');
  const message=$('#orbit-message');
  const vista=$('#approach-vista');
  vista.hidden=position!=='choose';
  if(position==='choose'){
    if(!vista.hasAttribute('src'))vista.src='assets/approach.webp?v=art11';
    title.textContent='Set course for Low Bell';
    const touch=matchMedia('(pointer: coarse)').matches;
    message.textContent='The mail is aboard. Plot a course on the chart before clearing the berth.'+(touch?'':' Press C for the chart.');
  }else{
    title.textContent=returning?'Low Bell to Saltglass':approach?'Saltglass Reach approach':routes[route].name;
    const land=$('#land-ship');
    const abort=$('#abort-crossing');
    land.textContent='Land';
    land.setAttribute('aria-label',returning || approach?'Land at the west berth':'Land at Low Bell');
    abort.hidden=position!=='crossing';
    abort.onclick=()=>sailTo('choose');
    land.onclick=()=>{
      if(land.disabled)return;
      if(approach || returning){
        screen=state.mission==='loaded'?'board':'log';
        sailTo('saltglass');
        return;
      }
      state.mission='delivered';
      state.receipt=true;
      screen='board';
      sailTo('low-bell');
      $('#quay-reply').showModal();
    };
    const touch=matchMedia('(pointer: coarse)').matches;
    const departure=returning?'Low Bell Quay':'the west berth';
    const keys=touch?'':approach?' Press B to berth, C for the chart, H for the helm keys.':' Press C for the chart, H for the helm keys.';
    const launchCall='Leaving '+departure+' on '+GAME_DATE+'.'+keys;
    const launched=state.flight?0:performance.now();
    const target=$('#flight-target');
    const targetClass=$('#target-class');
    const targetOwner=$('#target-owner');
    const speed=$('#flight-speed');
    const course=$('#flight-course');
    const gauge=$('#velocity-line');
    const contact=$('#target-contact');
    const targetName=$('#target-name');
    const targetRange=$('#target-range');
    crossing=runCrossing(field,activeCourse(),state.flight,(reading,x,y,tender)=>{
      let call='Hold thrust toward the marked buoy, then turn for Low Bell.';
      if(launched && performance.now()-launched<7000)call=launchCall;
      // Radio calls: "X to Shearwater:" and no quotes. Low Bell's relay sends only lower case.
      else if(reading.canDock)call=(approach || returning?'Saltglass to Shearwater: berth clear.':'low bell to shearwater: quay clear.')+(touch?' Land when ready.':' Press B to berth.');
      else if(reading.approaching)call=approach || returning?'Saltglass to Shearwater: brake between the markers.':'low bell to shearwater: brake between the markers.';
      else if(returning)call=reading.target==='West berth'?'The west berth lamps are ahead. Saltglass is listening.':'Clear the west buoy on the return to Saltglass.';
      else if(approach)call='Saltglass to Shearwater: return to the west berth when you’re ready to land.';
      else if(reading.target==='Low Bell')call=routes[route].underway;
      if(message.textContent!==call)message.textContent=call;
      const range=reading.target+' · '+reading.range+' m';
      if(target.textContent!==range){
        target.textContent=range;
        targetName.textContent=reading.target;
        targetClass.textContent=reading.targetClass;
        targetOwner.textContent=reading.targetOwner;
        targetRange.textContent=reading.range+' m';
      }
      const velocity=reading.speed+' m/s';
      if(speed.textContent!==velocity){
        speed.textContent=velocity;
        gauge.textContent='Speed '+velocity;
        gauge.style.setProperty('--velocity',reading.speed+'%');
      }
      if(course.textContent!==reading.course)course.textContent=reading.course;
      land.disabled=!reading.canDock;
      const clearance=String(reading.canDock);
      if(contact.dataset.clearance!==clearance)contact.dataset.clearance=clearance;
    },snapshot=>{
      state.flight=snapshot;
      save();
    },{radar:$('#radar'),hologram:$('#target-hologram')});
  }
}

$('#quay-receipt').onclick=()=>$('#quay-reply').showModal();
$('#quay-reply').addEventListener('close',()=>$('#quay-receipt').focus());
$('#quay-export').onclick=exportPortLog;
$('#quay-leave').onclick=()=>sailTo('returning');

const chart=$('#course-chart');
let chartFlight;

function activeCourse(){
  if(state.position==='approach')return 'home';
  if(state.position==='returning')return 'return';
  return state.route;
}

let chartDraft='west';
// Chart view, kept for the session: territory borders on or off and the zoom step (1x, 1.5x, 2x).
const chartView={borders:true,zoom:0};
// What the chart's info column says about each landing place.
const ports={
  saltglass:{destination:'West berth, Saltglass Reach',authority:'Soundings Office, Saltglass',
    standing:()=>state.paid.notice?'Filed pilot':'No record',cargo:'Mail, Salt, Tide tables',
    services:'Mail office, Outfitter, Reader lab',berths:'West berth, one packet stair'},
  lowbell:{destination:'Low Bell Quay',authority:'Low Bell yards',
    standing:()=>state.paid.mail?'Vouched for by the mail desk':'No record',cargo:'Mail, Copper wire, Lamp oil',
    services:'Mail office, Outfitter',berths:'Quay steps, two at low water'}
};
const hazards={west:'Sandbars at low water',cut:'Unsounded shoals in the old cut',home:'Shoals off the west berth at low water',return:'Sandbars at low water'};
function chartCourse(){
  if(state.position==='choose')return chartDraft;
  return state.navOff?null:activeCourse();
}
function renderChart(){
  const plotting=state.position==='choose';
  const route=chartCourse();
  const course=plotting?chartDraft:activeCourse();
  const entry=routes[course];
  const home=course==='home' || course==='return';
  const place=route?ports[home?'saltglass':'lowbell']:null;
  const none='None';
  $('#chart-destination').textContent=place?.destination ?? 'No course set';
  $('#chart-authority').textContent=place?.authority ?? none;
  $('#chart-standing').textContent=place?.standing() ?? none;
  $('#chart-cargo').textContent=place?.cargo ?? none;
  $('#chart-services').textContent=place?.services ?? none;
  $('#chart-berths').textContent=place?.berths ?? none;
  $('#chart-hazards').textContent=route?hazards[route]:'None plotted';
  $('#chart-date').textContent=GAME_DATE;
  $('#chart-route').textContent=plotting?'':!route?'Not plotted':entry?.name ?? (course==='return'?'West channel, inbound':'West berth approach');
  $('#chart-sounding').textContent=entry?.sounding ?? '';
  $('#chart-choices').hidden=!plotting;
  for(const choice of chart.querySelectorAll('.chart-choice'))choice.setAttribute('aria-pressed',String(choice.dataset.course===chartDraft));
  // Plot Course: on the berth it clears the berth on the drafted route; underway it restores a cleared course.
  const plot=$('#chart-plot');
  plot.hidden=!plotting && !(state.navOff && crossing);
  plot.disabled=plotting && !chartDraft;
  $('#chart-clear').disabled=!route;
  $('#chart-abort').hidden=state.position!=='crossing';
  $('#chart-redock').hidden=state.position!=='choose';
  const borders=$('#chart-borders');
  borders.textContent=chartView.borders?'Hide Borders':'Show Borders';
  borders.setAttribute('aria-pressed',String(!chartView.borders));
  $('#chart-zoom-out').disabled=chartView.zoom===0;
  $('#chart-zoom-in').disabled=chartView.zoom===chartZooms.length-1;
  const zoomNote=chartZooms[chartView.zoom]+' times';
  $('#chart-zoom-out').setAttribute('aria-label','Zoom the chart out, now '+zoomNote);
  $('#chart-zoom-in').setAttribute('aria-label','Zoom the chart in, now '+zoomNote);
  $('#chart-source').hidden=!entry;
  if(entry){
    const text=state.filing?.text ?? notices.amended.text;
    const spans=state.filing?.entities ?? [];
    const reading=$('#chart-reading');
    reading.replaceChildren(annotated(text,spans,true,true));
    if(!state.filing)reading.append(el('p','The original fitted reading was not saved.','small'));
    if(state.amendment)reading.append(el('p','Clerk’s amendment: “She” is Iona Vale.','small'));
  }
  paintCourseChart($('#chart-field'),route,chartFlight?.snapshot(),{borders:chartView.borders,zoom:chartZooms[chartView.zoom]});
}

function openChart(){
  if(chart.open)return;
  chartDraft=state.route ?? 'west';
  chartFlight=crossing;
  chartFlight?.pause(true);
  chart.showModal();
  renderChart();
}

function pickCourse(course){
  if(state.position!=='choose' || !course)return;
  chartDraft=course;
  renderChart();
}
$('#show-chart').onclick=openChart;
for(const choice of chart.querySelectorAll('.chart-choice'))choice.onclick=()=>pickCourse(choice.dataset.course);
$('#chart-field').addEventListener('click',event=>pickCourse(chartRouteAt(event.currentTarget,event.clientX,event.clientY)));
$('#chart-borders').onclick=()=>{chartView.borders=!chartView.borders;renderChart();};
$('#chart-zoom-out').onclick=()=>{chartView.zoom=Math.max(0,chartView.zoom-1);renderChart();if($('#chart-zoom-out').disabled)$('#chart-zoom-in').focus();};
$('#chart-zoom-in').onclick=()=>{chartView.zoom=Math.min(chartZooms.length-1,chartView.zoom+1);renderChart();if($('#chart-zoom-in').disabled)$('#chart-zoom-out').focus();};
$('#chart-clear').onclick=()=>{
  if(state.position==='choose')chartDraft=null;
  else{state.navOff=true;save();draw();}
  renderChart();
  $('#chart-done').focus();
};
$('#chart-plot').onclick=()=>{
  if(state.position!=='choose'){state.navOff=false;save();draw();renderChart();$('#chart-done').focus();return;}
  const route=chartDraft;
  if(!route)return;
  chart.close();
  sailTo('crossing',route);
};
$('#chart-redock').onclick=()=>{
  chart.close();
  sailTo('saltglass');
};
$('#chart-abort').onclick=()=>{
  chart.close();
  sailTo('choose');
};
chart.addEventListener('close',()=>{
  if(chart.open)return;
  chartFlight?.pause(false);
  chartFlight=null;
});
const helmHelp=$('#helm-help');
helmHelp.addEventListener('close',()=>crossing?.pause(false));
function openHelmHelp(){
  if(helmHelp.open || chart.open)return;
  crossing?.pause(true);
  helmHelp.showModal();
}

const helmKeys={ArrowLeft:'left',ArrowRight:'right',ArrowUp:'thrust',ArrowDown:'brake'};
window.addEventListener('keydown',event=>{
  if(helmHelp.open)return;
  if((crossing || state.position==='choose') && event.code==='KeyC' && !event.repeat &&
     !event.altKey && !event.ctrlKey && !event.metaKey){
    if(chart.open)chart.close();
    else openChart();
    return;
  }
  if(chart.open || helmHelp.open)return;
  if(!crossing || event.altKey || event.ctrlKey || event.metaKey)return;
  if((event.code==='KeyH' || event.key==='?') && !event.repeat){
    openHelmHelp();
  }else if(event.code==='KeyB' && !event.repeat){
    $('#land-ship').click();
  }else if(Object.hasOwn(helmKeys,event.key)){
    event.preventDefault();
    crossing.control(helmKeys[event.key],true);
  }
});
window.addEventListener('keyup',event=>{
  if(Object.hasOwn(helmKeys,event.key))crossing?.control(helmKeys[event.key],false);
});
for(const button of document.querySelectorAll('[data-helm]')){
  let heldByKey=false;
  const pointers=new Set();
  const update=()=>crossing?.control(button.dataset.helm,heldByKey || pointers.size>0);
  button.addEventListener('pointerdown',event=>{
    if(event.button!==0)return;
    button.setPointerCapture(event.pointerId);
    pointers.add(event.pointerId);
    update();
  });
  button.addEventListener('lostpointercapture',event=>{
    pointers.delete(event.pointerId);
    update();
  });
  button.addEventListener('keydown',event=>{
    if(event.key===' ' || event.key==='Enter'){
      event.preventDefault();
      heldByKey=true;
      update();
    }
  });
  button.addEventListener('keyup',event=>{
    if(event.key===' ' || event.key==='Enter'){
      heldByKey=false;
      update();
    }
  });
  button.addEventListener('blur',()=>{
    heldByKey=false;
    update();
  });
}

function clerkRecord(){
  const text=notices.amended.text;
  const span=word=>{
    const start=Array.from(text.slice(0,text.indexOf(word))).length;
    return {text:word,start,end:start+Array.from(word).length};
  };
  return {source:'harbor clerk',reviewed_reader:state.amendment,
    entity:{...span('Iona Vale'),label:'PER'},coreference:{mention:span('She'),antecedent:span('Iona Vale')}};
}

// Dispatch board: a list well on the left with the red selection bar, the dispatch title
// in a serif well and its text below on the right, and every action in the metal footer.
function drawBoard(content){
  const list=el('div',undefined,'bbs-list');
  const detail=el('div',undefined,'bbs-detail');
  const mission='Mail Bags to Low Bell';
  const title=el('h3',mission,'bbs-title');
  const desc=el('div',undefined,'bbs-desc');
  detail.append(title,desc);content.append(list,detail);
  const focusRow=()=>document.querySelector('.bbs-list [aria-pressed=true]')?.focus();
  if(state.mission!=='accepted')list.append(el('p',mission,'row selected'));
  if(state.mission==='open'){
    desc.append(el('p','Captain Vale needs a pilot who can read a notice. Take the outward mail to Low Bell; the packet office pays '+credits(PAYOUTS.mail).replace(/ cr$/,' credits')+' at the quay. Before the bags go aboard, the clerk needs the latest sounding with a named witness and the ship on it.'),
      el('p','Payment is '+credits(PAYOUTS.notice).replace(/ cr$/,' credits')+' for a clean filing and '+credits(PAYOUTS.mail).replace(/ cr$/,' credits')+' on delivery.'));
    command('Accept',()=>{state.mission='accepted';save();draw();focusRow();},'Accept dispatch');
    return;
  }
  if(state.mission==='loaded'){
    desc.append(el('p',berthNews.loaded));
    command('Depart',leavePort,'Depart for Low Bell');
    return;
  }
  if(state.mission==='delivered'){
    title.textContent=state.route?'Arrival Receipt':'Departure Copy';
    const receipt=el('dl',undefined,'label-lines receipt');
    labelLine(receipt,'Dispatch:',state.receipt?'Notice 42, 15 May, 11:00 sounding':'Corrected tables received');
    labelLine(receipt,'Vessel:','Shearwater to Low Bell');
    if(state.route)labelLine(receipt,'Route:',routes[state.route].name+'. '+routes[state.route].arrival);
    else labelLine(receipt,'Signed:','Mail transferred at the west berth. Signed for by Iona Vale.');
    const paid=[state.paid.notice && credits(PAYOUTS.notice)+' for notice 42',state.paid.mail && credits(PAYOUTS.mail)+' at the Low Bell quay'].filter(Boolean);
    if(paid.length)labelLine(receipt,'Paid:',paid.join('; '));
    const held=Object.keys(licenseNames).filter(id=>state.licenses[id]).map(id=>licenseNames[id]);
    if(held.length)labelLine(receipt,'Licenses:',held.join(', '));
    desc.append(receipt);
    if(state.receipt)desc.append(el('p',state.filing?'The clerk verified Iona Vale as the departure witness.':'The original fitted reading was not saved.','small'));
    else command('Replay',()=>{
      state.mission='accepted';state.notice='posted';state.amendment=null;state.filing=null;save();draw();
    },'Replay with the two tide notices');
    return;
  }
  const notice=notices[state.notice];
  for(const [id,n] of Object.entries(notices)){
    const tab=action('',()=>{state.notice=id;save();draw();focusRow();});
    tab.className='row';
    const date=el('small',id==='posted'?'14 May, forecast':'15 May, 11:00');
    date.id='notice-date-'+id;
    tab.append(el('span','Notice '+n.number),date);
    tab.setAttribute('aria-pressed',String(state.notice===id));
    tab.setAttribute('aria-label','Notice '+n.number);
    tab.setAttribute('aria-describedby',date.id);
    list.append(tab);
  }
  const spans=ready?read(notice.text):[];
  const marking=state.notice==='amended' && ready && !state.amendment ? pencilStep : null;
  if(!marking)pencilNote='';
  // On notice 42 the ship stays pencilled until a fitted reader marks it. While the pencil is out,
  // the pronoun and an unmarked signature become choosable too.
  let shown=state.notice==='amended'?pencilUnread(notice.text,spans,'Shearwater','vessel'):spans;
  if(marking){
    shown=pencilUnread(notice.text,shown,'She','pronoun').map(e=>e.text==='She'?{...e,label:'pronoun',unread:false}:e);
    if(!shown.some(e=>e.text==='Iona Vale'))shown=[...shown,{...pencilUnread(notice.text,[],'Iona Vale','person').at(-1),label:'name'}];
  }
  const pick=marking?e=>{
    if(pencilStep==='pronoun'){
      if(e.text==='She'){pencilStep='name';pencilNote='Now select the name “She” points back to.';}
      else pencilNote='“'+e.text+'” is not a pronoun. Find the word that stands in for the witness.';
    }else if(e.text==='Iona Vale'){
      state.amendment=state.reader;pencilStep=null;pencilNote='';save();
    }else pencilNote=e.text==='She'?'That is the pronoun. Now pick the name it stands for.':'“She” did not sound the berth as '+e.text+'. Who did?';
    draw();
    (document.querySelector('.bbs-desc mark.pronoun, .bbs-desc mark.name, .bbs-desc mark.person') ?? $('#service-commands button'))?.focus();
  }:null;
  desc.append(el('p','Notice '+notice.number+', Soundings Office:','label'),annotated(notice.text,shown,false,true,pick));
  if(state.notice==='amended' && ready){
    const original=spans.find(e=>e.text==='Iona Vale');
    desc.append(el('p',catalog[state.reader][0]+' reads the signature as '+(original?category(original.label):'unmarked')+'.','small'));
    if(owned('officer')>0 && (state.reader!=='crf' || drumReady())){
      try {
        const traced=JSON.parse(inspect(notice.text,state.reader,state.vessels,'watch')).pronouns
          .map(p=>p.pronoun.text+(p.status==='linked'?' → '+p.antecedent.text:' unsettled')).join('; ');
        desc.append(el('p','Watch Officer: '+(traced || 'no pronouns to trace')+'.','small'));
      } catch {}
    }
    if(state.amendment){
      const pencil=el('p',undefined,'pencil');pencil.append(el('span','Clerk’s pencil: ','label'),'Iona Vale is a person; “She” is Iona Vale.');
      desc.append(pencil);
      command('Erase Mark',()=>{state.amendment=null;save();draw();$('#service-commands button').focus();},'Erase amendment');
    }else if(marking){
      command('Put Away',()=>{pencilStep=null;draw();$('#service-commands button').focus();},'Put the pencil away');
    }else command('Mark Witness',()=>{
      pencilStep='pronoun';pencilNote='Pencil out. Select the pronoun that stands for the witness.';draw();
      document.querySelector('.bbs-desc mark')?.focus();
    },'Mark the witness: select the pronoun, then the name');
  }
  const feedback=el('p',pencilNote,'status');feedback.setAttribute('role','status');
  // The clerk's answers to a filing come with the clerk's face beside them.
  const clerk=line=>{feedback.replaceChildren(...[portrait('clerk')].filter(Boolean),line);};
  const send=command('File Notice '+notice.number,()=>{
    if(state.notice==='posted'){clerk('The clerk taps the date. “They printed this yesterday. Who actually went down to the water?”');return;}
    if(!state.amendment){clerk('The clerk needs a named witness. Check the signature and the following pronoun.');return;}
    if(!spans.some(e=>category(e.label)==='vessel')){clerk(state.vessels?'Ship unverified. Fit Harbor Pilot or Port Gazetteer to read the Vessel Register.':'Ship unverified. Fit the Vessel Register in the Outfitter to read the ship on the notice.');return;}
    state.filing={notice:notice.number,text:notice.text,reader:state.reader,vessel_register:state.vessels,entities:spans,amendment:clerkRecord(),evidence_status:'filed'};
    state.mission='loaded';save();
    screen='log';draw();$('#mail-reply').showModal();
  });
  send.disabled=!ready;desc.append(feedback);
}
$('#mail-reply').addEventListener('close',()=>{screen='board';draw();focusTitle();});
function isFitted(id) {return id==='vessels'?state.vessels:state.reader===id;}
function sprite(node,i,atlas=ATLAS){
  const {columns,rows}=atlas;
  const x=columns>1?(i%columns)*100/(columns-1):0, y=rows>1?Math.floor(i/columns)*100/(rows-1):0;
  node.style.backgroundPosition=x+'% '+y+'%';
}
// The store at the port the Shearwater is tied up at.
function shopPort(){return state.position==='low-bell'?'low-bell':'saltglass';}
function owned(id){if(outfits[id].issued)return Number(!!state.licenses[outfits[id].issued]);return stocked(id)?state.gear[id] ?? 0:Number(isFitted(id));}
function listed(id){if(outfits[id].issued)return owned(id)>0;return makers[outfits[id].maker].port===shopPort() || owned(id)>0;}
function shipSpace(){return SHIP_SPACE+Object.entries(state.gear).reduce((sum,[id,n])=>sum+(outfits[id].space ?? 0)*n,0);}
function freeSpace(){return shipSpace()-Object.entries(state.gear).reduce((sum,[id,n])=>sum+outfits[id].mass*n,0);}
function tons(n){return n+(n===1?' ton':' tons');}
// Purse: commas below a million, then millions to two places.
function credits(n){return n>=1e6?(Math.floor(n/1e4)/100).toFixed(2)+'M cr':n.toLocaleString('en-US')+' cr';}
// The Survey receiver opens the lab once it is aboard and the Shearwater is at Saltglass, where the lab is.
function opensLab(id){return id==='tide' || id==='neural' && owned('neural')>0 && shopPort()==='saltglass';}
// Why Buy is closed for a counted outfit, in this order: the limit, the license, the
// money, the hold. Null when the purchase can go through.
function buyBlock(id){
  const o=outfits[id];
  if(o.issued)return o.issued==='warrant'?'Issued by the clerk at Saltglass.':'Issued on the Low Bell quay.';
  // A one-off fitted outfit is simply aboard; the receiver runs from the lab at Saltglass.
  if(owned(id)>=o.max)return o.max>1?'Can\u2019t carry any more.':id==='neural'?'Aboard. Run it from the Reader Lab at Saltglass Reach.':'Aboard.';
  if(o.register && !state.vessels)return 'Needs the Vessel Register.';
  if(o.license && !state.licenses[o.license])return 'You need a '+licenseNames[o.license]+'.';
  if(o.price>state.credits)return 'Not enough credits.';
  if(o.mass-(o.space ?? 0)>freeSpace())return 'No room in the hold.';
  return null;
}
function sellBlock(id){
  const o=outfits[id];
  if(o.issued)return 'A license can\u2019t be sold.';
  if(!owned(id))return null;
  if((o.space ?? 0)-o.mass>freeSpace())return 'Clear the hold first.';
  return null;
}
// Benches for outfits that run something of their own on the notice or a test slip.
const ETCH_SLIP='The Petrel came alongside at the west berth, and the Shearwater made room for her.';
function clerkReference(){
  const text=notices.amended.text;
  return [['15 May 2026','DATE'],['11:00','TIME'],['Iona Vale','PER'],['Shearwater','VESSEL'],['Low Bell','LOC']].map(([word,label])=>{
    const start=Array.from(text.slice(0,text.indexOf(word))).length;
    return {text:word,start,end:start+Array.from(word).length,label};
  });
}
const workBenches={
  officer(preview,specs){
    const text=notices.amended.text;
    const watch=JSON.parse(inspect(text,state.reader,state.vessels,'watch'));
    const list=el('ol');
    for(const p of watch.pronouns)list.append(el('li',p.pronoun.text+' ['+p.pronoun.start+', '+p.pronoun.end+'): '+(p.status==='linked'?'→ '+p.antecedent.text:'unsettled')));
    preview.append(el('p','Notice 42 with '+catalog[state.reader][0]+':','label'),annotated(text,read(text)),list);
    specs([['Detector','Anno pronoun mentions'],['Linker','SimpleCorefResolver'],['Aboard',owned('officer')?'Yes, in the port ledger':'Not aboard']]);
  },
  etcher(preview,specs){
    const can=owned('etcher')>0 && state.licenses.warrant && state.vessels;
    preview.append(el('p','Test slip, register in:','label'),annotated(ETCH_SLIP,read(ETCH_SLIP,'pilot',true)));
    if(can){
      const label=el('label','Hull to etch:');const input=el('input');input.id='etch-name';label.htmlFor=input.id;input.maxLength=40;
      input.placeholder='Petrel';
      const note=el('p',undefined,'small');note.setAttribute('role','status');
      const etch=action('Etch Hull',()=>{
        const name=input.value.trim().replace(/\s+/g,' ');
        if(!HULL_NAME.test(name)){note.textContent='Letters, spaces, hyphens and apostrophes only, 2 to 40 characters.';return;}
        if([...state.etched,'Shearwater'].some(n=>n.toLowerCase()===name.toLowerCase())){note.textContent=name+' is already on the register.';return;}
        if(state.etched.length>=32){note.textContent='The register has no blank discs left.';return;}
        state.etched=[...state.etched,name];syncRegister();labResult=null;save();shop();draw();
        $('#etch-name')?.focus();
      });
      etch.className='row';
      preview.append(label,input,etch,note);
    }else preview.append(el('p','Etching needs the pen aboard, the Registry Warrant and the Vessel Register fitted.','small'));
    preview.append(el('p','Etched: '+(state.etched.length?state.etched.join(', '):'none yet')+'. The glass does not forgive: an etched hull stays on the register.','small'));
    specs([['Register','Shearwater'+(state.etched.length?' + '+state.etched.length+' etched':'')],['Pen',owned('etcher')?'Aboard':'Not aboard'],['Warrant',state.licenses.warrant?'Held':'Not held']]);
  },
  sounding(preview,specs){
    const text=notices.amended.text, gold=clerkReference();
    const score=JSON.parse(inspect(text,state.reader,state.vessels,'score:'+JSON.stringify(gold)));
    const pct=x=>Math.round(x*100)+'%';
    preview.append(el('p','Notice 42, '+catalog[state.reader][0]+(state.vessels?' with the register':'')+':','label'),annotated(text,read(text)));
    const lines=el('dl',undefined,'label-lines');
    labelLine(lines,'Clerk’s marks:',gold.map(g=>g.text+' '+category(g.label)).join(', '));
    labelLine(lines,'Exact:',score.strict.hits+' of '+score.reference+' found, '+score.predicted+' marked · precision '+pct(score.strict.precision)+', recall '+pct(score.strict.recall)+', F1 '+pct(score.strict.f1));
    labelLine(lines,'Range only:',score.boundary.hits+' of '+score.reference+' · F1 '+pct(score.boundary.f1));
    labelLine(lines,'Missed:',score.missed.map(m=>m.text+' '+category(m.label)).join(', ') || 'none');
    labelLine(lines,'Extra:',score.spurious.map(m=>m.text+' '+category(m.label)).join(', ') || 'none');
    preview.append(lines,el('p','Exact-match scoring in the Saltglass engine. Anno’s evaluation crate does not build for the browser yet.','small'));
    specs([['Reference','Clerk, notice 42'],['Match','Exact range and label'],['Strict F1',pct(score.strict.f1)]]);
  }
};
let shopPage=0;
function turnPage(step){
  const all=Object.keys(catalog).filter(listed);
  const page=Math.min(Math.max(0,Math.floor(all.indexOf(selected)/20)+step),Math.ceil(all.length/20)-1);
  selected=all[page*20];benchSide=Number(selected==='vessels' && state.vessels);shop();$('#tile-'+selected)?.focus();
}
$('#page-up').onclick=()=>turnPage(-1);$('#page-down').onclick=()=>turnPage(1);
function shop(){
  if(!listed(selected))selected=Object.keys(catalog).find(listed);
  // The label stays "Done" so the store buttons never move; from the ledger it returns there.
  $('#done').title=(screen==='ledger' || (screen==='log' && selected==='vessels' && state.vessels))?'Return to the port ledger':'';
  $('#out-title').textContent=shopPort()==='low-bell'?'Low Bell Outfitter':'Saltglass Reach Outfitter';
  $('#bay-reader').textContent=catalog[state.reader][0];
  $('#bay-roll').textContent=state.vessels?'Vessel Register':'Empty';
  $('#bay-free').textContent=tons(freeSpace());
  const inv=$('#inventory');inv.replaceChildren();
  const all=Object.keys(catalog).filter(listed);
  // The grid pages twenty cells at a time; the domes turn red when there is another page.
  const pages=Math.max(1,Math.ceil(all.length/20));
  if(all.includes(selected))shopPage=Math.floor(all.indexOf(selected)/20);
  shopPage=Math.min(Math.max(0,shopPage),pages-1);
  const shown=all.slice(shopPage*20,shopPage*20+20);
  $('#page-up').disabled=shopPage===0;$('#page-down').disabled=shopPage>=pages-1;
  for(const id of shown){
    const [name,index]=catalog[id];
    const tile=action('',()=>{selected=id;benchSide=Number(id==='vessels' && state.vessels);shop();$('#tile-'+id).focus();});tile.id='tile-'+id;tile.className='tile';
    tile.setAttribute('aria-pressed',String(id===selected));
    const icon=el('span',undefined,'sprite');sprite(icon,index);
    tile.append(icon,el('span',name,'tile-label'));
    const n=owned(id);
    tile.setAttribute('aria-description',(n?(stocked(id)?n+' aboard':'Fitted')+'. ':'')+makers[outfits[id].maker].name);
    if(n){
      const count=el('span',String(n),'owned');
      count.setAttribute('aria-hidden','true');
      tile.append(count);
    }
    inv.append(tile);
  }
  // The grid always shows its 4×5 cells; the unused ones stay empty.
  for(let i=shown.length;i<20;i++){const cell=el('span',undefined,'tile vacant');cell.setAttribute('aria-hidden','true');inv.append(cell);}
  const [name,index,desc]=catalog[selected];$('#item-name').textContent=name;$('#description').textContent=desc;
  // The description well is prose, then a requirement line after a blank line.
  const inBay=readers.includes(selected);
  const requires=({
    vessels:'the auxiliary socket.',neural:'Survey License.',
    tide:'two tide tapes from the Anno archive (941 KiB).',crf:'the reader bay and a trained CRF table from the Anno archive (934 KiB).',etcher:'Vessel Register, Registry Warrant.',spares:'Survey License.'})[selected] ?? (inBay?'the reader bay.':'');
  $('#requires').textContent=requires?'Requires: '+requires:'';
  $('#requires').hidden=!requires;
  sprite($('#large-icon'),index,PREVIEWS);
  priceBlock();
  const status=$('#outfit-status');
  const lab=opensLab(selected);
  $('#fit').textContent=lab?'Open Lab':'Buy';
  if(stocked(selected) && !lab){
    // Counted outfits trade for credits and need no reader.
    const block=buyBlock(selected), sell=sellBlock(selected);
    $('#fit').disabled=Boolean(block);$('#remove').disabled=!owned(selected) || Boolean(sell);
    status.textContent=block ?? sell ?? '';
  }else{
    $('#fit').disabled=!ready||(lab?false:isFitted(selected));$('#remove').disabled=!ready||selected!=='vessels'||!state.vessels;
    if(selected==='neural' && lab)$('#remove').disabled=false;
    status.textContent=!ready?(readerFailed?'Reader offline.':'Reader starting.')
      : !lab && isFitted(selected)?'Already fitted.'
      : selected==='vessels'?'Socket empty.':'';
  }
  status.hidden=!status.textContent;
  $('#bench-title').textContent='Bench: '+name;
  const link=$('#bench-anno'), capability=catalog[selected][3];
  link.textContent=capability.name;link.href=capability.doc;
  const specs=rows=>{
    const plate=el('dl',undefined,'label-lines');
    for(const [label,value] of rows)labelLine(plate,label+':',value);
    $('#equipment').replaceChildren(plate);
  };
  const preview=$('#preview');
  if(selected==='tide'){
    preview.replaceChildren(el('p','Dispatch carbon, west berth:','label'),el('p','Fox Cut is a channel. Mara Fox signed the receipt. Open the lab and pull both tapes to see how the heads mark the two names.'));
    specs([['Left head','CRF'],['Right head','HMM'],['Reels','941 KiB'],['Training','WikiANN, English']]);
    return;
  }
  if(selected==='neural'){
    preview.replaceChildren(el('p','Variable-label survey:','label'),el('p',shopPort()==='saltglass'?'Open the lab, set the dial to vessel and try the tide sounding with the Vessel Register out.':'The Reader Lab at Saltglass Reach runs the receiver. Take it home, set the dial to vessel and try the tide sounding with the Vessel Register out.'));
    specs([['Cartridge','GLiNER bi-edge v2.0'],['Weights','243 MB in, 122 MB F16 aboard'],['Channels','1 to 8 labels, tuned once'],['Processor','Anno, local CPU']]);
    return;
  }
  if(ready && Object.hasOwn(workBenches,selected)){
    preview.replaceChildren();
    // Not every reader can run the bench before its table is aboard.
    if(state.reader==='crf' && !drumReady()){
      if(drumState==='idle')fitDrum();
      preview.append(el('p',benchChecks[selected]),el('p','Waiting for the Context Drum’s table…','small'));
      $('#equipment').replaceChildren();
      return;
    }
    workBenches[selected](preview,specs);
    return;
  }
  if(!Object.hasOwn(benchCards,selected)){
    preview.replaceChildren(el('p',benchChecks[selected]));
    $('#equipment').replaceChildren();
    return;
  }
  const [test,first,second,front,back]=benchCards[selected];
  const atDesk=screen==='board' && state.mission==='accepted';
  preview.replaceChildren();
  if(!ready){
    preview.append(el('p',readerFailed?'The reader is offline. Reload to try the bench again.':'Warming the reader…','small'));
    $('#equipment').replaceChildren();
    return;
  }
  const onNotice=atDesk && useNotice;
  const fromLedger=screen==='ledger' && selected==='vessels';
  const text=onNotice?notices[state.notice].text:fromLedger?arrivalCopy:(benchSide && back?back:front);
  let reader=selected;
  if(selected==='pilot' && !onNotice && !benchSide)reader='patterns';
  if(selected==='vessels')reader='pilot';
  const withRoll=selected==='vessels'?Boolean(benchSide):state.vessels;
  const shutter=selected==='patterns' && !onNotice && benchSide;
  const rows=read(text,reader,withRoll);
  // The two bench positions (and, at the mission desk, the notice) are list rows.
  const positions=el('div',undefined,'bench-rows');
  const row=(label,pressed,fn)=>{
    const button=action(label,fn);button.className='row';button.setAttribute('aria-pressed',String(pressed));
    positions.append(button);
  };
  if(!onNotice || selected==='vessels'){
    [first,second].forEach((label,i)=>row(label,benchSide===i && !onNotice,()=>{
      benchSide=i;useNotice=false;shop();$('#preview [aria-pressed=true]').focus();
    }));
  }
  if(atDesk)row('Notice '+notices[state.notice].number,onNotice,()=>{useNotice=!useNotice;shop();$('#preview [aria-pressed=true]')?.focus();});
  preview.append(el('p',(onNotice?'Notice '+notices[state.notice].number:test)+':','label'),positions);
  if(shutter)preview.append(el('p',inspect(text,reader,withRoll,'redact'),'bench-copy'));
  else preview.append(annotated(text,rows,selected==='vessels'));
  if(selected==='vessels'){
    const hull=rows.find(row=>category(row.label)==='vessel');
    specs([['Ship socket',state.vessels?'Register fitted':'Empty'],['Register',benchSide?'Inserted':'Withdrawn'],['Hull return',hull?hull.text+', vessel':'No match']]);
    return;
  }
  const drumWaiting=reader==='crf' && !drumReady();
  if(drumWaiting)preview.append(el('p',drumState==='failed'?'The drum table did not arrive. Fit the drum or open the bench again to retry.':'Receiving the drum’s trained table (934 KiB) from the Anno release…','small'));
  const count=shutter?'Public copy':drumWaiting?'Table not aboard':rows.length+' '+(rows.length===1?'mention':'mentions');
  const mechanisms={pilot:'Stacked reader',crf:'Trained CRF (WikiANN)',registry:'Gazetteer',heuristic:'Case heuristics',patterns:'Pattern matching'};
  specs([['Mechanism',mechanisms[selected]],['Reader bay',isFitted(selected)?'Fitted':'Available'],['Bench return',count]]);
}
// Price plate: price and purse, a blank line, then mass and what is left to buy.
function priceBlock(){
  const o=outfits[selected], n=owned(selected);
  const available=selected==='tide'?'On the bench'
    : n>=o.max?'None' : o.max===1?'In stock' : (o.max-n)+(o.max-n===1?' unit':' units');
  const rows=[['Item Price:',o.price?credits(o.price):'No charge'],['You Have:',credits(state.credits)],['Item Mass:',tons(o.mass)],['Available:',available]];
  const plate=$('#price');plate.replaceChildren();
  rows.forEach(([name,value],i)=>{
    const dt=el('dt',name),dd=el('dd',value);
    if(i===2){dt.className=dd.className='group-start';}
    plate.append(dt,dd);
  });
}
// Buy or sell one counted outfit at its listed price.
function trade(sign){
  const o=outfits[selected];
  if(sign>0?buyBlock(selected):!owned(selected) || sellBlock(selected))return;
  const n=owned(selected)+sign;
  if(n)state.gear[selected]=n;else delete state.gear[selected];
  state.credits-=sign*o.price;
  ledgerNews((sign>0?'Bought ':'Sold ')+catalog[selected][0]+(o.price?' · '+(sign>0?'−':'+')+credits(o.price):''));
  save();shop();draw();
  const button=sign>0?$('#fit'):$('#remove');
  (button.disabled?$('#tile-'+selected) ?? $('#done'):button).focus();
}
function updateFit(){
  if(state.reader==='crf' && drumState==='failed')drumState='idle';
  labResult=null;save();shop();draw();
  (selected==='vessels'?$('#done'):$('#tile-'+selected)).focus();
  $('#signal').textContent='Anno WebAssembly · '+catalog[state.reader][0];
  if(state.reader==='crf')fitDrum();
}
$('#fit').onclick=()=>{if(stocked(selected) && !opensLab(selected)){trade(1);return;}if(opensLab(selected)){
  if(screen==='board' && state.mission==='accepted')state.sample=notices[state.notice].text;
  else if(state.sample===log)state.sample=experiments[selected][1];
  screen='lab';experiment=selected;labResult=null;$('#outfitter').close();draw();focusTitle();return;
}if(selected==='vessels'){state.vessels=true;benchSide=1;}else state.reader=selected;updateFit();};
$('#remove').onclick=()=>{if(stocked(selected)){trade(-1);return;}state.vessels=false;benchSide=0;updateFit();};
let shopEntry;
function openShop(item){
  shopEntry=document.activeElement;
  // Each port lists its own makers' line; an item it does not carry falls back to the first tile.
  selected=listed(item)?item:Object.keys(catalog).find(listed);benchSide=Number(selected==='vessels' && state.vessels);
  useNotice=screen==='board' && state.mission==='accepted' && state.position==='saltglass';
  // At the mission desk the bench (Test) can also read the selected notice.
  shop();$('#outfitter').showModal();$('#tile-'+selected).focus();
}
// The bench is its own small window stacked over the Outfitter.
const bench=$('#bench');
function openBench(){if(!bench.open){bench.showModal();$('#bench-title').focus();}}
$('#test').onclick=openBench;
$('#bench-done').onclick=()=>bench.close();
bench.addEventListener('close',()=>{if($('#outfitter').open)$('#test').focus();});
$('#shop').onclick=()=>openShop(screen==='log'?'vessels':state.reader);
// The service window covers the port's banks, so it carries its own way to the Outfitter.
$('#service-shop').onclick=()=>openShop(screen==='ledger' || screen==='board' && state.mission==='accepted' && !state.vessels?'vessels':state.reader);
$('#quay-shop').onclick=()=>openShop(state.reader);
$('#done').onclick=()=>{
  if(state.position==='saltglass' && screen==='log' && selected==='vessels' && state.vessels){
    screen='ledger';draw();shopEntry=$('#service-shop');
  }
  $('#outfitter').close();
};
$('#outfitter').addEventListener('close',()=>{
  if(bench.open)bench.close();
  if(screen==='lab' && ['neural','tide'].includes(selected))return;
  const origin=shopEntry?.id?document.getElementById(shopEntry.id):null;
  (origin || $('#shop')).focus();
  if(screen==='ledger' && selected==='vessels' && state.vessels){
    const mark=$('.ledger-sheet mark.vessel');
    if(mark){mark.classList.remove('stamp');void mark.offsetWidth;mark.classList.add('stamp');}
  }
});
$('#berth-contact').onclick=()=>{screen='ledger';draw();focusTitle();};
document.querySelectorAll('[data-screen]').forEach(b=>b.onclick=()=>{screen=b.dataset.screen;draw();focusTitle();});
$('#leave').onclick=leavePort;
$('#read-passage').onclick=()=>{screen='lab';experiment='mentions';labResult=null;draw();$('#sample').focus();};
function exportPortLog(){
  const dispatchCopy=screen==='board' || state.position==='low-bell';
  if(!dispatchCopy){
    const reader=screen==='ledger'?'pilot':state.reader;
    saveReport({reader,entities:read(arrivalCopy,reader)},arrivalCopy);
    return;
  }
  const notice=notices[state.notice];
  const report={...(state.filing ?? {notice:notice.number,text:notice.text})};
  if(!state.filing){
    if(state.notice==='amended' && state.amendment)report.amendment=clerkRecord();
    const legacy=state.mission==='loaded' || state.mission==='delivered';
    Object.assign(report,legacy?{reader:null,vessel_register:null,entities:[],evidence_status:'legacy_unrecorded'}:
      {reader:state.reader,vessel_register:state.vessels,entities:read(notice.text),evidence_status:'draft'});
  }
  if(state.receipt){
    report.receipt={signed_by:'Iona Vale',signed_as:'departure witness',vessel:'Shearwater',destination:'Low Bell'};
    if(state.route){
      report.receipt.route=routes[state.route].name;
      report.receipt.arrival=routes[state.route].arrival;
    }
  }
  saveReport(report,report.text);
}
function saveReport(report,text){
  const source=report.experiment==='redact'?{}:{text};
  const manifest='manifest' in report;
  const fitted=report.experiment==='tide'?{}:{reader:report.experiment==='neural'?report.model:state.reader,vessel_register:state.vessels,etched_hulls:state.etched};
  fitted.anno_revision=ANNO_REVISION;fitted.offsets='unicode_scalar';
  const blob=new Blob([manifest?report.manifest:JSON.stringify({...fitted,...report,...source},null,2)],{type:manifest?'text/plain':'application/json'});
  const a=el('a');a.href=URL.createObjectURL(blob);a.download=manifest?(experiment==='brat'?'saltglass.ann':'saltglass.bio'):'saltglass-log.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
};
draw();
if(state.position==='choose')openChart();
window.saltglassStarted=true;
try {
  const response=await fetch(new URL('./engine/pkg/saltglass_reader_bg.wasm?v=anno3',import.meta.url));
  if(!response.ok)throw new Error('Reader download failed');
  readerModule=WebAssembly.compileStreaming && response.headers.get('Content-Type')?.split(';')[0]==='application/wasm'
    ? await WebAssembly.compileStreaming(response)
    : await WebAssembly.compile(await response.arrayBuffer());
  await init({module_or_path:readerModule});ready=true;syncRegister();draw();if($('#outfitter').open)shop();if(chart.open)renderChart();$('#signal').textContent='Anno WebAssembly · '+catalog[state.reader][0];if(state.reader==='crf')fitDrum();}
catch {readerFailed=true;draw();if($('#outfitter').open)shop();$('#signal').textContent='Reader unavailable. Reload to retry.';}
