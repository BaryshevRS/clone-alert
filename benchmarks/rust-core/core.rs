use std::collections::HashMap;
use std::mem;
use std::slice;

#[derive(Clone, Copy, Default)]
struct Mark {
    hash: i32,
    index: u32,
}

fn hash_windows(ids: &[i32], minimum: usize) -> Vec<Mark> {
    const BASE: i32 = 37;
    let power = BASE.wrapping_pow(minimum as u32);
    let mut hash = 0i32;
    let mut marks = Vec::with_capacity(ids.len());
    let mut index = ids.len();
    while index > 0 {
        index -= 1;
        if ids[index] == 0 {
            hash = 0;
            let end = index.saturating_sub(minimum - 1);
            while index > end {
                let id = ids[index - 1];
                hash = BASE.wrapping_mul(hash).wrapping_add(id);
                if id == 0 {
                    break;
                }
                index -= 1;
            }
        } else {
            let tail = ids.get(index + minimum).copied().unwrap_or(0);
            hash = BASE
                .wrapping_mul(hash)
                .wrapping_add(ids[index])
                .wrapping_sub(power.wrapping_mul(tail));
            marks.push(Mark { hash, index: index as u32 });
        }
    }
    marks
}

fn sort_marks(marks: &mut Vec<Mark>) {
    let mut low = [0; 2048];
    let mut middle = [0; 2048];
    let mut high = [0; 1024];
    for mark in marks.iter() {
        let hash = mark.hash as u32;
        low[(hash & 2047) as usize] += 1;
        middle[((hash >> 11) & 2047) as usize] += 1;
        high[((hash ^ 0x80000000) >> 22) as usize] += 1;
    }
    for counts in [&mut low[..], &mut middle[..], &mut high[..]] {
        let mut start = 0;
        for count in counts {
            start += mem::replace(count, start);
        }
    }

    let mut sorted = vec![Mark::default(); marks.len()];
    // The initial reverse traversal establishes ascending token order for ties.
    for &mark in marks.iter().rev() {
        let slot = &mut low[(mark.hash as u32 & 2047) as usize];
        sorted[*slot] = mark;
        *slot += 1;
    }
    for &mark in &sorted {
        let slot = &mut middle[((mark.hash as u32 >> 11) & 2047) as usize];
        marks[*slot] = mark;
        *slot += 1;
    }
    for &mark in marks.iter() {
        let slot = &mut high[(((mark.hash as u32) ^ 0x80000000) >> 22) as usize];
        sorted[*slot] = mark;
        *slot += 1;
    }
    mem::swap(marks, &mut sorted);
}

#[derive(Default)]
struct Match {
    len: usize,
    marks: Vec<u32>,
}

impl Match {
    fn add_mark(&mut self, mark: u32) {
        if self.marks.last().is_some_and(|last| *last < mark) {
            self.marks.push(mark);
        } else if let Err(index) = self.marks.binary_search(&mark) {
            self.marks.insert(index, mark);
        }
    }

    fn has_mark_between(&self, low: i64, high: i64, excluded: Option<u32>) -> bool {
        let i = self.marks.partition_point(|mark| i64::from(*mark) < low);
        let i = i + usize::from(self.marks.get(i).is_some_and(|mark| Some(*mark) == excluded));
        self.marks.get(i).is_some_and(|mark| i64::from(*mark) <= high)
    }
}

const NO_MATCH: usize = usize::MAX;

#[derive(Default)]
struct Collector {
    matches: Vec<Match>,
    first: Vec<usize>,
    extra: HashMap<usize, Vec<usize>>,
    // The vector preserves insertion order for matches tied by all report sort keys.
    bucket_by_mark: HashMap<u32, usize>,
    buckets: Vec<Vec<usize>>,
}

impl Collector {
    fn collect(&mut self, ids: &[i32], marks: &[Mark], minimum: usize, output: &mut Vec<Match>) {
        self.first.clear();
        self.first.resize(marks.len(), NO_MATCH);
        let mut left = 0;
        while left + 1 < marks.len() {
            let mark1 = marks[left].index as usize;
            let mut skipped = 0;
            for right in left + 1..marks.len() {
                let mark2 = marks[right].index as usize;
                let distance = mark2 - mark1;
                if distance < minimum {
                    skipped += 1;
                    continue;
                }
                if mark1 != 0 && ids[mark1 - 1] != 0 && ids[mark1 - 1] == ids[mark2 - 1] {
                    continue;
                }
                if self.is_registered(left, right) {
                    continue;
                }
                let length = ids[mark1..]
                    .iter()
                    .zip(&ids[mark2..])
                    .take_while(|(a, b)| **a != 0 && a == b)
                    .count();
                if length >= minimum && length <= distance {
                    self.report(mark1 as u32, mark2 as u32, length, left, right);
                }
            }
            left += skipped + 1;
        }

        for bucket in self.buckets.drain(..) {
            for index in bucket {
                output.push(mem::take(&mut self.matches[index]));
            }
        }
        self.matches.clear();
        self.extra.clear();
        self.bucket_by_mark.clear();
    }

    fn is_registered(&self, left: usize, right: usize) -> bool {
        let first = self.first[left];
        let second = self.first[right];
        if first == NO_MATCH || second == NO_MATCH {
            return false;
        }
        if first == second {
            return true;
        }
        let left_extra = self.extra.get(&left);
        let right_extra = self.extra.get(&right);
        left_extra.is_some_and(|extra| {
            extra.contains(&second)
                || right_extra.is_some_and(|right| extra.iter().any(|entry| right.contains(entry)))
        }) || right_extra.is_some_and(|extra| extra.contains(&first))
    }

    fn add_membership(&mut self, pos: usize, index: usize) {
        if self.first[pos] == NO_MATCH {
            self.first[pos] = index;
        } else {
            self.extra.entry(pos).or_default().push(index);
        }
    }

    fn report(&mut self, mark1: u32, mark2: u32, length: usize, left: usize, right: usize) {
        let mut key = mark1;
        let first = self.first[left];
        if first != NO_MATCH {
            key = key.min(self.matches[first].marks[0]);
            if let Some(extra) = self.extra.get(&left) {
                for &index in extra {
                    key = key.min(self.matches[index].marks[0]);
                }
            }
        }
        let bucket_index = *self.bucket_by_mark.entry(key).or_insert_with(|| {
            self.buckets.push(Vec::new());
            self.buckets.len() - 1
        });
        let bucket = &mut self.buckets[bucket_index];
        let mut i = 0;
        while i < bucket.len() {
            let index = bucket[i];
            let entry = &mut self.matches[index];
            if entry.len == length {
                entry.add_mark(mark2);
                self.add_membership(right, index);
                return;
            }

            let start = i64::from(mark2);
            let length = length as i64;
            let existing = entry.len as i64;
            if existing > length {
                if entry.has_mark_between(start + length - existing, start - 1, Some(mark1)) {
                    return;
                }
            } else if entry.has_mark_between(start + 1, start + length - existing, None) {
                // Memberships still refer to removed matches, as in the TS collector.
                bucket.remove(i);
                continue;
            }
            i += 1;
        }

        let index = self.matches.len();
        bucket.push(index);
        self.matches.push(Match { len: length, marks: vec![mark1, mark2] });
        self.add_membership(left, index);
        self.add_membership(right, index);
    }
}

fn analyze(ids: &[i32], minimum: usize) -> Vec<u32> {
    if ids.len() < minimum {
        return Vec::new();
    }
    let mut marks = hash_windows(ids, minimum);
    sort_marks(&mut marks);
    let mut collector = Collector::default();
    let mut matches = Vec::new();
    for group in marks.chunk_by(|a, b| a.hash == b.hash) {
        if group.len() > 1 {
            collector.collect(ids, group, minimum, &mut matches);
        }
    }
    matches.sort_by(|a, b| {
        b.len.cmp(&a.len)
            .then_with(|| b.marks.len().cmp(&a.marks.len()))
            .then_with(|| a.marks[0].cmp(&b.marks[0]))
    });

    let mut packed = Vec::with_capacity(matches.iter().map(|m| m.marks.len() + 2).sum());
    for entry in matches {
        packed.push(entry.len as u32);
        packed.push(entry.marks.len() as u32);
        packed.extend(entry.marks);
    }
    packed
}

#[repr(C)]
pub struct ResultBuffer {
    data: *mut u32,
    length: usize,
    capacity: usize,
}

#[unsafe(no_mangle)]
pub unsafe extern "C" fn clone_alert_analyze(
    ids: *const i32,
    count: usize,
    minimum: u32,
) -> ResultBuffer {
    // The bridge validates the typed array and keeps it alive for this call.
    let ids = if count == 0 { &[] } else { unsafe { slice::from_raw_parts(ids, count) } };
    let mut packed = analyze(ids, minimum as usize);
    let result = ResultBuffer {
        data: packed.as_mut_ptr(),
        length: packed.len(),
        capacity: packed.capacity(),
    };
    mem::forget(packed);
    result
}

#[unsafe(no_mangle)]
pub unsafe extern "C" fn clone_alert_free(buffer: ResultBuffer) {
    drop(unsafe { Vec::from_raw_parts(buffer.data, buffer.length, buffer.capacity) });
}
