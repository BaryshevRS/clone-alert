#[path = "../../native/token_buffer.rs"]
mod token_buffer;

use oxc_allocator::Allocator;
use oxc_parser::{Kind, Parser, config::TokensParserConfig};
use oxc_span::SourceType;
use std::{slice, str};
use token_buffer::{TokenBuffer, Utf16Offsets};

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

    let offsets = Utf16Offsets::new(source);
    for token in &result.tokens {
        if token.kind() == Kind::Eof || token.start() == token.end() {
            continue;
        }
        let kind = match token.kind() {
            Kind::NoSubstitutionTemplate | Kind::TemplateHead | Kind::TemplateMiddle | Kind::TemplateTail => 1,
            Kind::RegExp => 2,
            _ => 0,
        };
        spans.extend([offsets.at(token.start()), offsets.at(token.end()), kind]);
    }
    spans
}

#[unsafe(no_mangle)]
pub unsafe extern "C" fn clone_alert_scan_tokens(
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
