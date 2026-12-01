use anno::backends::stacked::ConflictStrategy;
use anno::{EntityCategory, EntityType, HashMapLexicon, LexiconNER, Model, StackedNER};
use std::cell::RefCell;
use wasm_bindgen::prelude::*;

/// The hull every register carries. Further hulls are etched by the player.
const REGISTERED_HULL: &str = "Shearwater";
const MAX_ETCHED: usize = 32;
const MAX_HULL_CHARS: usize = 40;

thread_local! {
    static TRAINED_CRF: std::cell::OnceCell<anno::backends::CrfNER> = const { std::cell::OnceCell::new() };
    static TRAINED_HMM: std::cell::OnceCell<anno::backends::HmmNER> = const { std::cell::OnceCell::new() };
    static ETCHED: RefCell<Vec<String>> = const { RefCell::new(Vec::new()) };
}

fn err(e: impl std::fmt::Display) -> JsValue {
    JsValue::from_str(&e.to_string())
}

/// Install a table verified by the host in this worker's WASM instance.
#[wasm_bindgen]
pub fn install_table(reader: &str, bytes: &[u8]) -> Result<(), JsValue> {
    match reader {
        "trained_crf" => {
            let weights = serde_json::from_slice(bytes).map_err(err)?;
            TRAINED_CRF.with(|slot| {
                slot.get_or_init(|| anno::backends::CrfNER::from_weights(weights));
            });
        }
        "trained_hmm" => {
            let model = anno::backends::HmmNER::from_params_json(bytes).map_err(err)?;
            TRAINED_HMM.with(|slot| {
                slot.get_or_init(|| model);
            });
        }
        _ => return Err(JsValue::from_str("Unknown table")),
    }
    Ok(())
}

/// Whether a verified table is already installed in this instance.
#[wasm_bindgen]
pub fn has_table(reader: &str) -> bool {
    match reader {
        "trained_crf" => TRAINED_CRF.with(|slot| slot.get().is_some()),
        "trained_hmm" => TRAINED_HMM.with(|slot| slot.get().is_some()),
        _ => false,
    }
}

/// A hull name the etching pen accepts: letters, spaces, hyphens and apostrophes, 2 to 40
/// characters, starting with a letter.
fn hull_name(name: &str) -> Option<String> {
    let name = name.split_whitespace().collect::<Vec<_>>().join(" ");
    let chars = name.chars().count();
    let ok = (2..=MAX_HULL_CHARS).contains(&chars)
        && name.chars().next().is_some_and(char::is_alphabetic)
        && name.chars().all(|c| c.is_alphabetic() || c == ' ' || c == '-' || c == '\'' || c == '’');
    ok.then_some(name)
}

/// Replace the etched hulls in this instance's vessel register. Takes a JSON array of names and
/// returns the accepted names (deduplicated, case-insensitively, against the registered hull).
#[wasm_bindgen]
pub fn set_register(hulls_json: &str) -> Result<String, JsValue> {
    let names: Vec<String> = serde_json::from_str(hulls_json).map_err(err)?;
    let mut accepted: Vec<String> = Vec::new();
    for name in names.iter().filter_map(|n| hull_name(n)) {
        let key = name.to_lowercase();
        if key == REGISTERED_HULL.to_lowercase() || accepted.iter().any(|a| a.to_lowercase() == key) {
            continue;
        }
        if accepted.len() == MAX_ETCHED {
            break;
        }
        accepted.push(name);
    }
    ETCHED.with(|slot| *slot.borrow_mut() = accepted.clone());
    Ok(serde_json::json!(accepted).to_string())
}

/// The port registry, with the vessel register's hulls when it is seated.
fn registry(vessels: bool) -> LexiconNER {
    let mut lexicon = HashMapLexicon::new("Saltglass port registry");
    for (name, kind) in [
        ("Iona Vale", EntityType::Person),
        ("Vale", EntityType::Person),
        ("Saltglass Reach", EntityType::Location),
        ("Low Bell", EntityType::Location),
        ("Brackwater Packet Company", EntityType::Organization),
    ] {
        lexicon.insert(&name.to_lowercase(), kind, 1.0);
    }
    if vessels {
        let vessel = || EntityType::custom("VESSEL", EntityCategory::Misc);
        lexicon.insert(&REGISTERED_HULL.to_lowercase(), vessel(), 1.0);
        ETCHED.with(|slot| {
            for name in slot.borrow().iter() {
                lexicon.insert(&name.to_lowercase(), vessel(), 1.0);
            }
        });
    }
    LexiconNER::new(lexicon)
}

fn mentions(text: &str, reader: &str, vessels: bool) -> Result<Vec<anno::Entity>, JsValue> {
    if text.len() > 32_000 {
        return Err(JsValue::from_str("Log exceeds 32 KB"));
    }
    // The context drum is the trained CRF: the same table the tide comparator verifies.
    if reader == "trained_crf" || reader == "crf" || reader == "trained_hmm" {
        let run = |model: Option<&dyn Model>| {
            model
                .ok_or_else(|| JsValue::from_str("Fit the trained table first"))?
                .extract_entities(text, None)
                .map_err(err)
        };
        return if reader == "trained_hmm" {
            TRAINED_HMM.with(|slot| run(slot.get().map(|m| m as &dyn Model)))
        } else {
            TRAINED_CRF.with(|slot| run(slot.get().map(|m| m as &dyn Model)))
        };
    }
    let model: Box<dyn Model> = match reader {
        // Register entries first; patterns keep only the spans the register left open.
        "pilot" => Box::new(
            StackedNER::builder()
                .layer(registry(vessels))
                .layer(anno::RegexNER::new())
                .strategy(ConflictStrategy::Priority)
                .build(),
        ),
        "registry" => Box::new(registry(vessels)),
        "patterns" => Box::new(anno::RegexNER::new()),
        "heuristic" => Box::new(anno::backends::HeuristicNER::new()),
        _ => return Err(JsValue::from_str("Unknown reader")),
    };
    model.extract_entities(text, None).map_err(err)
}

fn span_json(e: &anno::Entity) -> serde_json::Value {
    serde_json::json!({"text": e.text, "start": e.start(), "end": e.end()})
}

#[wasm_bindgen]
pub fn extract(text: &str, reader: &str, vessels: bool) -> Result<String, JsValue> {
    let entities = mentions(text, reader, vessels)?;
    let rows: Vec<_> = entities
        .into_iter()
        .map(|e| {
            serde_json::json!({
                "text": e.text, "label": e.entity_type.as_label(), "start": e.start(), "end": e.end(),
                "source": e.provenance.as_ref().map(|p| &p.source),
                "rule": e.provenance.as_ref().and_then(|p| p.pattern.as_ref())
            })
        })
        .collect();
    Ok(serde_json::Value::Array(rows).to_string())
}

#[derive(Clone, Copy, PartialEq)]
enum Gender {
    Feminine,
    Masculine,
}

/// Third-person personal pronouns the watch officer traces, with their gender when they carry one.
fn third_person(word: &str) -> Option<Option<Gender>> {
    match word.to_lowercase().as_str() {
        "she" | "her" | "hers" | "herself" => Some(Some(Gender::Feminine)),
        "he" | "him" | "his" | "himself" => Some(Some(Gender::Masculine)),
        "they" | "them" | "their" | "theirs" | "themselves" => Some(None),
        _ => None,
    }
}

/// Watch officer: Anno's pronoun detector proposes pronouns beside the fitted reader's names,
/// and the rule-based resolver links them. A pronoun whose gender disagrees with the first
/// gendered pronoun already in its chain is left unsettled instead of linked.
fn watch(text: &str, reader: &str, vessels: bool) -> Result<serde_json::Value, JsValue> {
    use anno::backends::coref::mention_ranking::MentionRankingCoref;
    use anno::backends::coref::simple::SimpleCorefResolver;
    use std::collections::BTreeMap;

    let mut entities = mentions(text, reader, vessels)?;
    MentionRankingCoref::new()
        .supplement_with_pronouns(text, &mut entities)
        .map_err(err)?;
    // Keep the names and the third-person pronouns; the detector also admits you, this and one.
    entities.retain(|e| e.mention_type.is_none() || third_person(&e.text).is_some());
    let resolved = SimpleCorefResolver::default().resolve_entities(&entities);
    let mut chains: BTreeMap<_, Vec<&anno::Entity>> = BTreeMap::new();
    for entity in &resolved {
        if let Some(id) = entity.canonical_id {
            chains.entry(id).or_default().push(entity);
        }
    }
    let is_pronoun = |e: &anno::Entity| e.mention_type.is_some() && third_person(&e.text).is_some();
    let mut rows = Vec::new();
    for entity in resolved.iter().filter(|e| is_pronoun(e)) {
        let gender = third_person(&entity.text).flatten();
        let chain = entity.canonical_id.and_then(|id| chains.get(&id));
        let before: Vec<&&anno::Entity> = chain
            .map(|c| c.iter().filter(|m| m.start() < entity.start()).collect())
            .unwrap_or_default();
        let chain_gender = before.iter().filter(|m| is_pronoun(m)).find_map(|m| third_person(&m.text).flatten());
        let antecedent = before.iter().find(|m| !is_pronoun(m));
        let (status, antecedent) = match antecedent {
            None => ("unsettled", None),
            Some(_) if gender.is_some() && chain_gender.is_some() && gender != chain_gender => ("unsettled", None),
            Some(a) => ("linked", Some(span_json(a))),
        };
        rows.push(serde_json::json!({"pronoun": span_json(entity), "status": status, "antecedent": antecedent}));
    }
    let names: Vec<_> = resolved.iter().filter(|e| e.mention_type.is_none()).map(span_json).collect();
    Ok(serde_json::json!({"pronouns": rows, "names": names}))
}

/// Sounding line: score the fitted reader against a clerk's reference. Exact match only: a
/// strict hit needs the same character range and the same label; a boundary hit needs only
/// the same range. This is a small scorer in the site engine, not Anno's evaluation crate.
fn score(text: &str, reader: &str, vessels: bool, gold_json: &str) -> Result<serde_json::Value, JsValue> {
    #[derive(serde::Deserialize)]
    struct Mark {
        start: usize,
        end: usize,
        label: String,
    }
    let gold: Vec<Mark> = serde_json::from_str(gold_json).map_err(err)?;
    let predicted = mentions(text, reader, vessels)?;
    let same_range = |g: &Mark, p: &anno::Entity| g.start == p.start() && g.end == p.end();
    let same_label = |g: &Mark, p: &anno::Entity| g.label.eq_ignore_ascii_case(p.entity_type.as_label());
    let strict = gold.iter().filter(|g| predicted.iter().any(|p| same_range(g, p) && same_label(g, p))).count();
    let boundary = gold.iter().filter(|g| predicted.iter().any(|p| same_range(g, p))).count();
    let ratio = |a: usize, b: usize| if b == 0 { 0.0 } else { a as f64 / b as f64 };
    let f1 = |p: f64, r: f64| if p + r == 0.0 { 0.0 } else { 2.0 * p * r / (p + r) };
    let mode = |hits: usize| {
        let (p, r) = (ratio(hits, predicted.len()), ratio(hits, gold.len()));
        serde_json::json!({"hits": hits, "precision": p, "recall": r, "f1": f1(p, r)})
    };
    let chars: Vec<char> = text.chars().collect();
    let slice = |s: usize, e: usize| chars.get(s..e).map(|c| c.iter().collect::<String>()).unwrap_or_default();
    let missed: Vec<_> = gold
        .iter()
        .filter(|g| !predicted.iter().any(|p| same_range(g, p) && same_label(g, p)))
        .map(|g| serde_json::json!({"text": slice(g.start, g.end), "start": g.start, "end": g.end, "label": g.label}))
        .collect();
    let spurious: Vec<_> = predicted
        .iter()
        .filter(|p| !gold.iter().any(|g| same_range(g, p) && same_label(g, p)))
        .map(|p| serde_json::json!({"text": p.text, "start": p.start(), "end": p.end(), "label": p.entity_type.as_label()}))
        .collect();
    Ok(serde_json::json!({
        "reference": gold.len(), "predicted": predicted.len(),
        "strict": mode(strict), "boundary": mode(boundary),
        "missed": missed, "spurious": spurious
    }))
}

#[wasm_bindgen]
pub fn inspect(text: &str, reader: &str, vessels: bool, task: &str) -> Result<String, JsValue> {
    use anno::backends::coref::simple::SimpleCorefResolver;
    use anno::backends::inference::extract_relation_triples_simple;
    use serde_json::json;
    use std::collections::BTreeMap;

    if text.len() > 32_000 {
        return Err(JsValue::from_str("Log exceeds 32 KB"));
    }
    if task == "redact" {
        return Ok(anno::pii::redact_patterns(text));
    }
    if task == "watch" {
        return Ok(watch(text, reader, vessels)?.to_string());
    }
    if let Some(gold) = task.strip_prefix("score:") {
        return Ok(score(text, reader, vessels, gold)?.to_string());
    }
    let entities = mentions(text, reader, vessels)?;
    match task {
        "brat" => return Ok(anno::export::to_brat(text, &entities, false)),
        "conll" => return Ok(anno::export::to_conll(text, &entities)),
        _ => {}
    }
    if entities.len() > 96 {
        return Err(JsValue::from_str("Choose a shorter passage for pair analysis (up to 96 mentions)."));
    }
    match task {
        "links" => {
            let mut groups = BTreeMap::new();
            for entity in SimpleCorefResolver::default().resolve_entities(&entities) {
                if let Some(id) = entity.canonical_id {
                    groups.entry(id).or_insert_with(Vec::new).push(json!({
                        "text":entity.text, "start":entity.start(), "end":entity.end()
                    }));
                }
            }
            Ok(json!(groups.into_values().filter(|g| g.len() > 1).collect::<Vec<_>>()).to_string())
        }
        "relations" => {
            let triples = extract_relation_triples_simple(&entities, text,
                &["FOUNDED","WORKS_FOR","LOCATED_IN"], &Default::default());
            Ok(json!(triples.iter().map(|r| json!({
                "head":entities[r.head_idx].text, "predicate":r.relation_type,
                "tail":entities[r.tail_idx].text
            })).collect::<Vec<_>>()).to_string())
        }
        _ => Err(JsValue::from_str("Unknown experiment")),
    }
}
