//! Survey receiver: Anno's GLiNERBiCandle (bi-encoder GLiNER on Candle) for the browser.
//!
//! The host fetches and verifies every file, converts the checkpoint's F32 PyTorch weights to
//! an F16 safetensors buffer, and passes the bytes in. Offsets in the returned rows are Unicode
//! scalar values (characters), as Anno reports them.
use anno::backends::gliner_bi_candle::{GLiNERBiCandle, LabelEmbeddings};
use candle_core::pickle::{Object, Stack};
use wasm_bindgen::prelude::*;

fn err(e: impl std::fmt::Display) -> JsError {
    JsError::new(&e.to_string())
}

/// Index a PyTorch checkpoint from its `data.pkl` record: one row per tensor with its name,
/// dtype, shape, element offset and storage entry. Only contiguous tensors are accepted.
#[wasm_bindgen]
pub fn pth_index(pickle: &[u8], archive: &str) -> Result<String, JsError> {
    let mut reader = std::io::BufReader::new(pickle);
    let mut stack = Stack::empty();
    stack.read_loop(&mut reader).map_err(err)?;
    let object = stack.finalize().map_err(err)?;
    let Object::Dict(entries) = object else {
        return Err(JsError::new("The checkpoint is not a plain state dict."));
    };
    let dir = std::path::PathBuf::from(format!("{archive}/data"));
    let mut rows = Vec::new();
    for (name, value) in entries {
        let Some(info) = value.into_tensor_info(name, &dir).map_err(err)? else { continue };
        if !info.layout.is_contiguous() {
            return Err(JsError::new(&format!("Tensor {} is not contiguous.", info.name)));
        }
        rows.push(serde_json::json!({
            "name": info.name,
            "dtype": format!("{:?}", info.dtype),
            "shape": info.layout.dims(),
            "offset": info.layout.start_offset(),
            "storage": info.path,
        }));
    }
    Ok(serde_json::Value::Array(rows).to_string())
}

#[wasm_bindgen]
pub struct Receiver(GLiNERBiCandle);

#[wasm_bindgen]
pub struct Channels(LabelEmbeddings);

#[wasm_bindgen]
impl Channels {
    pub fn labels(&self) -> String {
        serde_json::json!(self.0.labels()).to_string()
    }
}

#[wasm_bindgen]
impl Receiver {
    /// Assemble the model from the checkpoint's `gliner_config.json`, its tokenizer, the label
    /// encoder's tokenizer and one safetensors buffer.
    #[wasm_bindgen(constructor)]
    pub fn new(config: &[u8], tokenizer: &[u8], label_tokenizer: &[u8], weights: Vec<u8>) -> Result<Receiver, JsError> {
        GLiNERBiCandle::from_assets("knowledgator/gliner-bi-edge-v2.0", config, tokenizer, label_tokenizer, weights)
            .map(Receiver)
            .map_err(err)
    }

    /// Encode the listening words once; reuse the result for every passage.
    pub fn encode(&self, labels_json: &str) -> Result<Channels, JsError> {
        let labels: Vec<String> = serde_json::from_str(labels_json).map_err(err)?;
        let labels: Vec<&str> = labels.iter().map(String::as_str).collect();
        self.0.encode_labels(&labels).map(Channels).map_err(err)
    }

    pub fn extract(&self, text: &str, channels: &Channels, threshold: f32) -> Result<String, JsError> {
        let entities = self.0.extract_with_label_embeddings(text, &channels.0, threshold).map_err(err)?;
        let rows: Vec<_> = entities
            .iter()
            .map(|e| {
                serde_json::json!({
                    "text": e.text, "label": e.entity_type.as_label(),
                    "start": e.start(), "end": e.end(), "score": e.confidence
                })
            })
            .collect();
        Ok(serde_json::Value::Array(rows).to_string())
    }
}
