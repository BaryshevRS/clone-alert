use std::mem;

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

#[unsafe(no_mangle)]
pub unsafe extern "C" fn clone_alert_free_tokens(buffer: TokenBuffer) {
    drop(unsafe { Vec::from_raw_parts(buffer.data, buffer.len, buffer.capacity) });
}

pub struct Utf16Offsets(Option<Vec<u32>>);

impl Utf16Offsets {
    pub fn new(source: &str) -> Self {
        if source.is_ascii() {
            return Self(None);
        }
        let mut offsets = vec![0; source.len() + 1];
        let mut offset = 0;
        for (byte, ch) in source.char_indices() {
            offsets[byte] = offset;
            offset += ch.len_utf16() as u32;
        }
        offsets[source.len()] = offset;
        Self(Some(offsets))
    }

    pub fn at(&self, byte: u32) -> u32 {
        self.0.as_ref().map_or(byte, |map| map[byte as usize])
    }
}
