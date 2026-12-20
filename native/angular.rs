use std::{ptr, slice, str};

use tsrs_ast::{Kind, Node, SourceFileParseOptions};
use tsrs_core::{P, ScriptKind, arena::Region, tspath};
use tsrs_scanner::get_token_pos_of_node;

use crate::token_buffer::Utf16Offsets;

#[repr(C)]
struct Template {
    text: *mut u8,
    len: usize,
    offset: u32,
}

impl Template {
    fn new(text: &str, offset: u32) -> Self {
        let bytes: Box<[u8]> = text.as_bytes().into();
        let len = bytes.len();
        let text = Box::into_raw(bytes).cast();
        Self { text, len, offset }
    }
}

impl Drop for Template {
    fn drop(&mut self) {
        let bytes = ptr::slice_from_raw_parts_mut(self.text, self.len);
        // SAFETY: this is the slice transferred by Template::new.
        drop(unsafe { Box::from_raw(bytes) });
    }
}

#[repr(C)]
pub struct Templates {
    data: *mut Template,
    len: usize,
}

impl From<Option<Vec<Template>>> for Templates {
    fn from(templates: Option<Vec<Template>>) -> Self {
        match templates {
            Some(templates) => {
                let templates = templates.into_boxed_slice();
                let len = templates.len();
                let data = Box::into_raw(templates).cast();
                Self { data, len }
            }
            None => Self {
                data: ptr::null_mut(),
                len: 0,
            },
        }
    }
}

fn component_metadata(node: P<Node>) -> Option<P<Node>> {
    if node.kind() != Kind::Decorator {
        return None;
    }
    let call = node.as_decorator().expression();
    if call.kind() != Kind::CallExpression {
        return None;
    }
    let call = call.as_call_expression();
    if call.expression.kind() != Kind::Identifier || call.expression.text() != "Component" {
        return None;
    }
    let &arg = call.arguments.nodes().first()?;
    (arg.kind() == Kind::ObjectLiteralExpression).then_some(arg)
}

fn template_initializer(property: P<Node>) -> Option<P<Node>> {
    if property.kind() != Kind::PropertyAssignment {
        return None;
    }
    let property = property.as_property_assignment();
    let name = property.name();
    if name.kind() != Kind::Identifier || name.text() != "template" {
        return None;
    }
    let value = property.initializer();
    matches!(
        value.kind(),
        Kind::StringLiteral | Kind::NoSubstitutionTemplateLiteral
    )
    .then_some(value)
}

fn extract(file_name: &str, source: &str) -> Option<Vec<Template>> {
    let region = Region::new_scratch(source.len());
    let _scope = region.enter();
    let file_name = tspath::get_normalized_absolute_path(file_name, "/");
    if tspath::get_encoded_root_length(&file_name) == tspath::EncodedRootLength::Relative {
        return None;
    }
    let options = SourceFileParseOptions {
        file_name,
        ..Default::default()
    };
    let file = tsrs_parser::parse_source_file_owned(options, source.into(), ScriptKind::TS);
    if !file.diagnostics().is_empty() {
        return None;
    }

    let offsets = Utf16Offsets::new(source);
    let mut templates = Vec::new();
    let mut pending = vec![file.as_node()];
    while let Some(node) = pending.pop() {
        if let Some(config) = component_metadata(node) {
            for value in config
                .as_object_literal_expression()
                .properties
                .nodes()
                .iter()
                .copied()
                .filter_map(template_initializer)
            {
                let start = get_token_pos_of_node(value, file, false);
                let text = value.text();
                // A replacement character can be the result of decoding a lone surrogate escape.
                if text.contains('\u{fffd}')
                    || !matches!(
                        source.as_bytes().get(start as usize),
                        Some(b'\'' | b'"' | b'`')
                    )
                {
                    return None;
                }
                templates.push(Template::new(text, offsets.at(start) + 1));
            }
        }
        let children_start = pending.len();
        node.for_each_child(&mut |child| {
            pending.push(child);
            false
        });
        pending[children_start..].reverse();
    }
    Some(templates)
}

/// # Safety
/// Both pointers must reference readable byte ranges of their respective lengths for this call.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn clone_alert_extract_angular_templates(
    file_name: *const u8,
    file_name_len: usize,
    source: *const u8,
    source_len: usize,
) -> Templates {
    if u32::try_from(source_len).is_err() {
        return None.into();
    }
    // SAFETY: the Node-API bridge owns both input buffers until the call returns.
    let file_name = unsafe { slice::from_raw_parts(file_name, file_name_len) };
    let source = unsafe { slice::from_raw_parts(source, source_len) };
    match (str::from_utf8(file_name), str::from_utf8(source)) {
        (Ok(file_name), Ok(source)) => extract(file_name, source).into(),
        _ => None.into(),
    }
}

/// # Safety
/// `templates` must come from `clone_alert_extract_angular_templates` and be freed only once.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn clone_alert_free_angular_templates(templates: Templates) {
    if !templates.data.is_null() {
        let entries = ptr::slice_from_raw_parts_mut(templates.data, templates.len);
        // SAFETY: the slice and its entry buffers were transferred by Templates::from.
        drop(unsafe { Box::from_raw(entries) });
    }
}
