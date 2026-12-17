#[path = "../oxc-tokenizer/token_buffer.rs"]
mod token_buffer;

use tsrs_ast::Kind;
use tsrs_core::{alloc_str, arena::Region};
use tsrs_scanner::Scanner;
use token_buffer::{TokenBuffer, Utf16Offsets};

fn can_start_regexp(previous: Option<Kind>) -> bool {
    use Kind::*;
    !matches!(
        previous,
        Some(
            Identifier | PrivateIdentifier | StringLiteral | NumericLiteral | BigIntLiteral
                | NoSubstitutionTemplateLiteral | RegularExpressionLiteral | ThisKeyword
                | SuperKeyword | TrueKeyword | FalseKeyword | CloseParenToken | CloseBracketToken
                | CloseBraceToken | PlusPlusToken | MinusMinusToken
        )
    )
}

fn scan(source: &str) -> Vec<u32> {
    use Kind::*;
    if source.len() > u32::MAX as usize {
        return vec![1, 0];
    }

    // The published scanner accepts arena-backed strings with a static type.
    // The scanner and all token values stay inside this per-file region.
    let region = Region::new_scratch(source.len());
    let _scope = region.enter();
    let offsets = Utf16Offsets::new(source);
    let mut scanner = Scanner::new();
    scanner.set_text(alloc_str(source));
    let mut template_depths = Vec::<u32>::new();
    let mut previous = None;
    let mut spans = vec![0, 0];

    loop {
        let mut token = scanner.scan();
        if token == EndOfFile {
            return spans;
        }
        if token == CloseBraceToken && template_depths.last() == Some(&0) {
            token = scanner.re_scan_template_token(false);
        }
        if token == SlashToken && can_start_regexp(previous) {
            token = scanner.re_scan_slash_token(false);
        }

        match token {
            TemplateHead => template_depths.push(0),
            TemplateTail => {
                template_depths.pop();
            }
            OpenBraceToken => {
                if let Some(depth) = template_depths.last_mut() {
                    *depth += 1;
                }
            }
            CloseBraceToken => {
                if let Some(depth) = template_depths.last_mut() {
                    *depth -= 1;
                }
            }
            _ => {}
        }
        let start = scanner.token_start();
        let end = scanner.token_end();
        if start >= end
            || !source.is_char_boundary(start as usize)
            || !source.is_char_boundary(end as usize)
        {
            return vec![1, 0];
        }
        let template = matches!(
            token,
            NoSubstitutionTemplateLiteral | TemplateHead | TemplateMiddle | TemplateTail
        );
        spans.extend([offsets.at(start), offsets.at(end), u32::from(template)]);
        previous = Some(token);
    }
}

#[unsafe(no_mangle)]
pub unsafe extern "C" fn clone_alert_scan_tokens(
    source: *const u8,
    len: usize,
    _dialect: u32,
) -> TokenBuffer {
    // Node supplies this synchronous call with a live UTF-8 string.
    let bytes = unsafe { std::slice::from_raw_parts(source, len) };
    std::str::from_utf8(bytes)
        .map_or_else(|_| vec![1, 0], scan)
        .into()
}
