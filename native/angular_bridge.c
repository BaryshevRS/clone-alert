#include <node_api.h>
#include <stdint.h>
#include <stdlib.h>

typedef struct {
    const char *text;
    size_t len;
    uint32_t offset;
} Template;

typedef struct {
    const Template *data;
    size_t len;
} Templates;

extern Templates clone_alert_extract_angular_templates(const char *file, size_t file_len,
                                                      const char *source, size_t source_len);
extern void clone_alert_free_angular_templates(Templates templates);

static char *read_utf8(napi_env env, napi_value value, size_t *len) {
    if (napi_get_value_string_utf8(env, value, NULL, 0, len) != napi_ok) return NULL;
    char *text = malloc(*len + 1);
    if (text == NULL) return NULL;
    if (napi_get_value_string_utf8(env, value, text, *len + 1, len) != napi_ok) {
        free(text);
        return NULL;
    }
    return text;
}

static napi_status set_template(napi_env env, napi_value result, uint32_t index, const Template *template) {
    napi_value value, code, offset;
    napi_status status = napi_create_object(env, &value);
    if (status != napi_ok) return status;
    status = napi_create_string_utf8(env, template->text, template->len, &code);
    if (status != napi_ok) return status;
    status = napi_create_uint32(env, template->offset, &offset);
    if (status != napi_ok) return status;
    const napi_property_descriptor attributes[] = {
        { "code", NULL, NULL, NULL, NULL, code, napi_default_jsproperty, NULL },
        { "offset", NULL, NULL, NULL, NULL, offset, napi_default_jsproperty, NULL }
    };
    status = napi_define_properties(env, value, 2, attributes);
    if (status != napi_ok) return status;
    return napi_set_element(env, result, index, value);
}

static napi_value extract(napi_env env, napi_callback_info info) {
    size_t argc = 2;
    napi_value args[2];
    if (napi_get_cb_info(env, info, &argc, args, NULL, NULL) != napi_ok || argc != 2) {
        napi_throw_type_error(env, NULL, "Expected a file name and source text");
        return NULL;
    }
    size_t file_len, source_len;
    char *file = read_utf8(env, args[0], &file_len);
    char *source = read_utf8(env, args[1], &source_len);
    if (file == NULL || source == NULL) {
        free(file);
        free(source);
        napi_throw_error(env, NULL, "Could not read the file name and source text");
        return NULL;
    }
    Templates templates = clone_alert_extract_angular_templates(file, file_len, source, source_len);
    free(file);
    free(source);

    napi_value result;
    if (templates.data == NULL) {
        return napi_get_undefined(env, &result) == napi_ok ? result : NULL;
    }
    napi_status status = napi_create_array_with_length(env, templates.len, &result);
    for (uint32_t i = 0; status == napi_ok && i < templates.len; i++) {
        status = set_template(env, result, i, &templates.data[i]);
    }
    clone_alert_free_angular_templates(templates);
    if (status != napi_ok) {
        napi_throw_error(env, NULL, "Could not create the Angular template result");
        return NULL;
    }
    return result;
}

napi_value clone_alert_register_angular(napi_env env, napi_value exports) {
    napi_value function;
    if (napi_create_function(env, "extractAngularInlineTemplates", NAPI_AUTO_LENGTH, extract, NULL, &function) != napi_ok ||
        napi_set_named_property(env, exports, "extractAngularInlineTemplates", function) != napi_ok) {
        napi_throw_error(env, NULL, "Could not export the Angular template extractor");
        return NULL;
    }
    return exports;
}
