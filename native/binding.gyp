{
  "targets": [
    {
      "target_name": "clone_alert",
      "sources": [
        "../benchmarks/oxc-tokenizer/bridge.c",
        "../benchmarks/rust-core/bridge.c"
      ],
      "defines": ["NAPI_VERSION=8", "CLONE_ALERT_COMBINED_ADDON"],
      "conditions": [
        ["OS=='win'", {
          "libraries": [
            "<(module_root_dir)/target/release/clone_alert_tsrs_scanner.lib",
            "advapi32.lib", "bcrypt.lib", "dbghelp.lib", "ntdll.lib",
            "kernel32.lib", "Synchronization.lib", "userenv.lib", "ws2_32.lib"
          ]
        }],
        ["OS=='mac'", {
          "libraries": ["<(module_root_dir)/target/release/libclone_alert_tsrs_scanner.a"]
        }],
        ["OS=='linux'", {
          "libraries": [
            "<(module_root_dir)/target/release/libclone_alert_tsrs_scanner.a",
            "-ldl", "-lpthread", "-lm", "-lrt", "-lutil"
          ]
        }]
      ]
    }
  ]
}
