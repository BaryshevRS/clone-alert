#[path = "../oxc-tokenizer/token_buffer.rs"]
mod token_buffer;

#[cfg(feature = "combined-addon")]
#[path = "../rust-core/core.rs"]
mod match_engine;

use tsrs_ast::Kind;
use tsrs_core::{LanguageVariant, alloc_str, arena::Region};
use tsrs_scanner::Scanner;
use token_buffer::{TokenBuffer, Utf16Offsets};

#[repr(u32)]
enum SpanKind {
    Plain = 0,
    TemplateAtoms = 1,
    Identifier = 3,
    Literal = 4,
    WholeInterpolatedTemplate = 5,
}

fn can_start_regexp(previous: Option<Kind>) -> bool {
    use Kind::*;
    !matches!(
        previous,
        Some(
            Identifier | PrivateIdentifier | StringLiteral | NumericLiteral | BigIntLiteral
                | NoSubstitutionTemplateLiteral | RegularExpressionLiteral | ThisKeyword
                | SuperKeyword | TrueKeyword | FalseKeyword | NullKeyword | CloseParenToken
                | CloseBracketToken | CloseBraceToken | PlusPlusToken | MinusMinusToken
        )
    )
}

// Match the stock tokenizer's single token for a template with substitutions in native mode.
fn template_end(source: &[u8], start: usize) -> u32 {
    let mut i = start + 1;
    let mut expression_depth = 0;
    while i < source.len() {
        match source[i] {
            b'\\' => i += 1,
            b'`' if expression_depth == 0 => return (i + 1) as u32,
            b'$' if source.get(i + 1) == Some(&b'{') => {
                expression_depth += 1;
                i += 1;
            }
            b'}' if expression_depth > 0 => expression_depth -= 1,
            _ => {}
        }
        i += 1;
    }
    source.len() as u32
}

fn scan(source: &str, dialect: u32) -> Vec<u32> {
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
    let language = dialect & 3;
    if matches!(language, 1 | 3) {
        scanner.set_language_variant(LanguageVariant::JSX);
    }
    // Dialect 3 is JSX in JavaScript. Bit 2 opts out of PMD token rules.
    let pmd_typescript = language != 3 && dialect & 4 == 0;
    let mut template_depths = Vec::<u32>::new();
    let mut previous = None;
    let mut spans = vec![0, 0];

    loop {
        let mut token = scanner.scan();
        if token == EndOfFile {
            return spans;
        }
        // The stock TypeScript AST scanner still treats this contextual keyword as an identifier.
        if token == ImmediateKeyword {
            token = Identifier;
        }
        if token == CloseBraceToken && template_depths.last() == Some(&0) {
            token = scanner.re_scan_template_token(false);
        }
        if pmd_typescript && token == SlashToken && can_start_regexp(previous) {
            token = scanner.re_scan_slash_token(false);
        }

        let start = scanner.token_start();
        let whole_template = !pmd_typescript && token == TemplateHead;
        let end = if whole_template {
            let end = template_end(source.as_bytes(), start as usize);
            scanner.reset_token_state(end);
            end
        } else {
            scanner.token_end()
        };
        match token {
            TemplateHead if !pmd_typescript => {}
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
        if start >= end
            || !source.is_char_boundary(start as usize)
            || !source.is_char_boundary(end as usize)
        {
            return vec![1, 0];
        }
        let kind = match token {
            Identifier | PrivateIdentifier => SpanKind::Identifier,
            TemplateHead if whole_template => SpanKind::WholeInterpolatedTemplate,
            NoSubstitutionTemplateLiteral | TemplateHead | TemplateMiddle | TemplateTail
                if pmd_typescript => SpanKind::TemplateAtoms,
            StringLiteral | NumericLiteral | BigIntLiteral | RegularExpressionLiteral
            | NoSubstitutionTemplateLiteral => SpanKind::Literal,
            _ => SpanKind::Plain,
        };
        spans.extend([offsets.at(start), offsets.at(end), kind as u32]);
        previous = Some(token);
    }
}

#[unsafe(no_mangle)]
pub unsafe extern "C" fn clone_alert_scan_tokens(
    source: *const u8,
    len: usize,
    dialect: u32,
) -> TokenBuffer {
    // Node supplies this synchronous call with a live UTF-8 string.
    let bytes = unsafe { std::slice::from_raw_parts(source, len) };
    std::str::from_utf8(bytes)
        .map_or_else(|_| vec![1, 0], |source| scan(source, dialect))
        .into()
}
