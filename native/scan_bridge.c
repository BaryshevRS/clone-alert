#include <node_api.h>
#include <stdint.h>
#include <stdlib.h>
#include <string.h>

typedef struct {
    uint32_t *data;
    size_t len;
    size_t capacity;
} TokenBuffer;

extern TokenBuffer clone_alert_scan_tokens(const char *source, size_t len, uint32_t dialect);
extern void clone_alert_free_tokens(TokenBuffer buffer);

#ifdef CLONE_ALERT_COMBINED_ADDON
extern napi_value clone_alert_register_analyze(napi_env env, napi_value exports);
extern napi_value clone_alert_register_angular(napi_env env, napi_value exports);
#endif

static napi_value scan(napi_env env, napi_callback_info info) {
    size_t argc = 2;
    napi_value args[2];
    size_t len;
    uint32_t dialect;
    if (napi_get_cb_info(env, info, &argc, args, NULL, NULL) != napi_ok || argc != 2 ||
        napi_get_value_string_utf8(env, args[0], NULL, 0, &len) != napi_ok ||
        napi_get_value_uint32(env, args[1], &dialect) != napi_ok) {
        napi_throw_type_error(env, NULL, "Expected source text and a dialect number");
        return NULL;
    }
    char *source = malloc(len + 1);
    if (source == NULL) {
        napi_throw_error(env, NULL, "Could not allocate the source buffer");
        return NULL;
    }
    if (napi_get_value_string_utf8(env, args[0], source, len + 1, &len) != napi_ok) {
        free(source);
        napi_throw_error(env, NULL, "Could not encode the source");
        return NULL;
    }

    TokenBuffer spans = clone_alert_scan_tokens(source, len, dialect);
    free(source);
    const size_t count = spans.len;
    void *output;
    napi_value buffer;
    napi_status status = napi_create_arraybuffer(env, count * sizeof(uint32_t), &output, &buffer);
    if (status == napi_ok) {
        memcpy(output, spans.data, count * sizeof(uint32_t));
    }
    clone_alert_free_tokens(spans);

    napi_value result;
    if (status != napi_ok ||
        napi_create_typedarray(env, napi_uint32_array, count, buffer, 0, &result) != napi_ok) {
        napi_throw_error(env, NULL, "Could not allocate the token result");
        return NULL;
    }
    return result;
}

static napi_value init(napi_env env, napi_value exports) {
    napi_value function;
    if (napi_create_function(env, "scan", NAPI_AUTO_LENGTH, scan, NULL, &function) != napi_ok ||
        napi_set_named_property(env, exports, "scan", function) != napi_ok) {
        napi_throw_error(env, NULL, "Could not export the native scanner");
        return NULL;
    }
#ifdef CLONE_ALERT_COMBINED_ADDON
    if (clone_alert_register_analyze(env, exports) == NULL) return NULL;
    return clone_alert_register_angular(env, exports);
#else
    return exports;
#endif
}

NAPI_MODULE(NODE_GYP_MODULE_NAME, init)
