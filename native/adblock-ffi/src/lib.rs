use std::ffi::{CStr, CString};
use std::os::raw::c_char;
use std::slice;
use std::sync::RwLock;

use adblock::engine::Engine;
use adblock::lists::{FilterSet, ParseOptions};
use adblock::request::Request;

pub struct ZenithAdblockHandle {
    engine: RwLock<Engine>,
}

#[repr(C)]
pub struct ZenithNetworkResult {
    pub matched: bool,
    pub important: bool,
}

#[repr(C)]
pub struct ZenithCosmeticResult {
    pub css: *mut c_char,
    pub script: *mut c_char,
}

#[repr(C)]
pub struct ZenithBytes {
    pub ptr: *mut u8,
    pub len: usize,
}

unsafe fn cstr_to_str<'a>(ptr: *const c_char) -> &'a str {
    if ptr.is_null() {
        return "";
    }
    unsafe { CStr::from_ptr(ptr) }.to_str().unwrap_or("")
}

fn to_cstring_ptr(value: &str) -> *mut c_char {
    CString::new(value)
        .map(|s| s.into_raw())
        .unwrap_or(std::ptr::null_mut())
}

#[no_mangle]
pub unsafe extern "C" fn zenith_adblock_from_rules(rules_utf8: *const c_char) -> *mut ZenithAdblockHandle {
    let raw = unsafe { cstr_to_str(rules_utf8) };
    let rules: Vec<String> = raw.lines().map(|l| l.to_string()).collect();

    let mut filter_set = FilterSet::new(false);
    filter_set.add_filters(&rules, ParseOptions::default());
    let engine = Engine::new_with_filter_set(filter_set);

    Box::into_raw(Box::new(ZenithAdblockHandle {
        engine: RwLock::new(engine),
    }))
}

#[no_mangle]
pub unsafe extern "C" fn zenith_adblock_from_serialized(
    data: *const u8,
    len: usize,
) -> *mut ZenithAdblockHandle {
    if data.is_null() || len == 0 {
        return std::ptr::null_mut();
    }
    let bytes = unsafe { slice::from_raw_parts(data, len) };
    let mut engine = Engine::default();
    if engine.deserialize(bytes).is_err() {
        return std::ptr::null_mut();
    }
    Box::into_raw(Box::new(ZenithAdblockHandle {
        engine: RwLock::new(engine),
    }))
}

#[no_mangle]
pub unsafe extern "C" fn zenith_adblock_serialize(handle: *const ZenithAdblockHandle) -> ZenithBytes {
    if handle.is_null() {
        return ZenithBytes {
            ptr: std::ptr::null_mut(),
            len: 0,
        };
    }
    let guard = match unsafe { &*handle }.engine.read() {
        Ok(g) => g,
        Err(_) => {
            return ZenithBytes {
                ptr: std::ptr::null_mut(),
                len: 0,
            };
        }
    };
    let mut bytes = guard.serialize();
    let len = bytes.len();
    let ptr = bytes.as_mut_ptr();
    std::mem::forget(bytes);
    ZenithBytes { ptr, len }
}

#[no_mangle]
pub unsafe extern "C" fn zenith_adblock_check_network(
    handle: *const ZenithAdblockHandle,
    url: *const c_char,
    source_url: *const c_char,
    request_type: *const c_char,
) -> ZenithNetworkResult {
    if handle.is_null() {
        return ZenithNetworkResult {
            matched: false,
            important: false,
        };
    }
    let url_str = unsafe { cstr_to_str(url) };
    let src_str = unsafe { cstr_to_str(source_url) };
    let type_str = unsafe { cstr_to_str(request_type) };

    let Ok(req) = Request::new(url_str, src_str, type_str) else {
        return ZenithNetworkResult {
            matched: false,
            important: false,
        };
    };

    let guard = match unsafe { &*handle }.engine.read() {
        Ok(g) => g,
        Err(_) => {
            return ZenithNetworkResult {
                matched: false,
                important: false,
            };
        }
    };

    let res = guard.check_network_request(&req);
    ZenithNetworkResult {
        matched: res.matched && res.exception.is_none(),
        important: res.important,
    }
}

#[no_mangle]
pub unsafe extern "C" fn zenith_adblock_cosmetic_resources(
    handle: *const ZenithAdblockHandle,
    url: *const c_char,
) -> ZenithCosmeticResult {
    if handle.is_null() {
        return ZenithCosmeticResult {
            css: std::ptr::null_mut(),
            script: std::ptr::null_mut(),
        };
    }
    let url_str = unsafe { cstr_to_str(url) };
    let guard = match unsafe { &*handle }.engine.read() {
        Ok(g) => g,
        Err(_) => {
            return ZenithCosmeticResult {
                css: std::ptr::null_mut(),
                script: std::ptr::null_mut(),
            };
        }
    };

    let res = guard.url_cosmetic_resources(url_str);
    let selectors: Vec<String> = res.hide_selectors.into_iter().take(600).collect();
    let css = if selectors.is_empty() {
        String::new()
    } else {
        format!("{} {{ display: none !important; }}", selectors.join(", "))
    };

    ZenithCosmeticResult {
        css: to_cstring_ptr(&css),
        script: to_cstring_ptr(&res.injected_script),
    }
}

#[no_mangle]
pub unsafe extern "C" fn zenith_adblock_free_engine(handle: *mut ZenithAdblockHandle) {
    if !handle.is_null() {
        drop(unsafe { Box::from_raw(handle) });
    }
}

#[no_mangle]
pub unsafe extern "C" fn zenith_adblock_free_string(ptr: *mut c_char) {
    if !ptr.is_null() {
        drop(unsafe { CString::from_raw(ptr) });
    }
}

#[no_mangle]
pub unsafe extern "C" fn zenith_adblock_free_bytes(bytes: ZenithBytes) {
    if !bytes.ptr.is_null() && bytes.len > 0 {
        drop(unsafe { Vec::from_raw_parts(bytes.ptr, bytes.len, bytes.len) });
    }
}
