#include <node_api.h>
#include <stdint.h>
#include <string.h>

typedef struct {
    uint32_t *data;
    size_t length;
    size_t capacity;
} ResultBuffer;

extern ResultBuffer clone_alert_analyze(const int32_t *ids, size_t count, uint32_t minimum);
extern void clone_alert_free(ResultBuffer buffer);

static napi_value analyze(napi_env env, napi_callback_info info) {
    size_t argc = 2;
    napi_value args[2];
    napi_typedarray_type type;
    size_t count;
    void *ids;
    napi_value buffer;
    bool ordinary_buffer;
    uint32_t minimum;

    if (napi_get_cb_info(env, info, &argc, args, NULL, NULL) != napi_ok || argc != 2 ||
        napi_get_typedarray_info(env, args[0], &type, &count, &ids, &buffer, NULL) != napi_ok ||
        type != napi_int32_array || count > INT32_MAX ||
        napi_is_arraybuffer(env, buffer, &ordinary_buffer) != napi_ok || !ordinary_buffer ||
        napi_get_value_uint32(env, args[1], &minimum) != napi_ok || minimum == 0) {
        napi_throw_type_error(env, NULL, "Expected an Int32Array and a positive token minimum");
        return NULL;
    }

    ResultBuffer packed = clone_alert_analyze(ids, count, minimum);
    const size_t bytes = packed.length * sizeof(uint32_t);
    void *output;
    napi_status status = napi_create_arraybuffer(env, bytes, &output, &buffer);
    if (status == napi_ok && bytes != 0) {
        memcpy(output, packed.data, bytes);
    }
    clone_alert_free(packed);

    napi_value result;
    if (status != napi_ok ||
        napi_create_typedarray(env, napi_uint32_array, bytes / sizeof(uint32_t), buffer, 0, &result) != napi_ok) {
        napi_throw_error(env, NULL, "Could not allocate the match result");
        return NULL;
    }
    return result;
}

#ifdef CLONE_ALERT_COMBINED_ADDON
napi_value clone_alert_register_analyze(napi_env env, napi_value exports) {
#else
static napi_value init(napi_env env, napi_value exports) {
#endif
    napi_value method;
    if (napi_create_function(env, "analyze", NAPI_AUTO_LENGTH, analyze, NULL, &method) != napi_ok ||
        napi_set_named_property(env, exports, "analyze", method) != napi_ok) {
        napi_throw_error(env, NULL, "Could not initialize the Rust match engine");
        return NULL;
    }
    return exports;
}

#ifndef CLONE_ALERT_COMBINED_ADDON
NAPI_MODULE(NODE_GYP_MODULE_NAME, init)
#endif
