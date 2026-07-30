# Example data

All examples are synthetic and can be redistributed with the project.

- `healthy/`: clean SRT and WebVTT inputs that pass the repository contract.
- `broken/`: intentionally malformed or low-quality inputs used to prove failure
  paths and repair guidance.
- `tracks/`: aligned English and Simplified Chinese tracks used by the
  cross-track comparison demo.

Try the real CLI:

```bash
node bin/caption-contract.js lint examples/healthy --fail-on warning
node bin/caption-contract.js lint examples/broken --format json
node bin/caption-contract.js compare \
  examples/tracks/product-demo.en.srt \
  examples/tracks/product-demo.zh.srt
```

The second command is expected to exit with code `1`.
