use oxc_allocator::Allocator;
use oxc_parser::{Kind, Parser, config::TokensParserConfig};
use oxc_span::SourceType;
use std::{mem, slice, str};

#[repr(C)]
pub struct TokenBuffer {
    data: *mut u32,
    len: usize,
    capacity: usize,
}

impl From<Vec<u32>> for TokenBuffer {
    fn from(mut values: Vec<u32>) -> Self {
        let result = Self {
            data: values.as_mut_ptr(),
            len: values.len(),
            capacity: values.capacity(),
        };
        mem::forget(values);
        result
    }
}

fn scan(source: &str, dialect: u32) -> Vec<u32> {
    let allocator = Allocator::default();
    let source_type = if dialect == 2 { SourceType::d_ts() } else { SourceType::ts() };
    let result = Parser::new(&allocator, source, source_type)
        .with_config(TokensParserConfig)
        .parse();
    // Header: fatal error and diagnostic count. Subsequent triples are UTF-16 spans and kind flags.
    let mut spans = Vec::with_capacity(2 + 3 * result.tokens.len());
    spans.extend([u32::from(result.fatal_error), result.diagnostics.len() as u32]);
    if result.fatal_error {
        return spans;
    }

    let utf16_offsets = if source.is_ascii() {
        None
    } else {
        let mut offsets = vec![0; source.len() + 1];
        let mut offset = 0;
        for (byte, ch) in source.char_indices() {
            offsets[byte] = offset;
            offset += ch.len_utf16() as u32;
        }
        offsets[source.len()] = offset;
        Some(offsets)
    };
    let position = |byte: u32| utf16_offsets.as_ref().map_or(byte, |map| map[byte as usize]);
    for token in &result.tokens {
        if token.kind() == Kind::Eof || token.start() == token.end() {
            continue;
        }
        let kind = match token.kind() {
            Kind::NoSubstitutionTemplate | Kind::TemplateHead | Kind::TemplateMiddle | Kind::TemplateTail => 1,
            Kind::RegExp => 2,
            _ => 0,
        };
        spans.extend([position(token.start()), position(token.end()), kind]);
    }
    spans
}

#[unsafe(no_mangle)]
pub unsafe extern "C" fn clone_alert_oxc_tokens(
    source: *const u8,
    len: usize,
    dialect: u32,
) -> TokenBuffer {
    // Node supplies this synchronous call with a live UTF-8 string.
    let bytes = unsafe { slice::from_raw_parts(source, len) };
    str::from_utf8(bytes)
        .map_or_else(|_| vec![1, 0], |source| scan(source, dialect))
        .into()
}

#[unsafe(no_mangle)]
pub unsafe extern "C" fn clone_alert_oxc_free(buffer: TokenBuffer) {
    drop(unsafe { Vec::from_raw_parts(buffer.data, buffer.len, buffer.capacity) });
}
