# Readex Pro (self-hosted)

Variable font (weights 160–700), SIL Open Font License 1.1 (`OFL.txt`), split by script the same way Google Fonts does:

| file | used for |
| --- | --- |
| `readex-pro-arabic.woff2` | Arabic (preloaded: the platform is Arabic-first) |
| `readex-pro-latin-core.woff2` | ASCII + common punctuation — what almost every page shows |
| `readex-pro-latin-rest.woff2` | the rest of Google's "latin" range (é, ü, ©, arrows…) — downloaded only when a page contains one |
| `readex-pro-latin-ext.woff2` | extended Latin |
| `readex-pro-latin.woff2` | source of the two latin files above (not shipped; used by `scripts/icons.mjs`) |

The `unicode-range` of each file is in `FONT_RANGES` in `scripts/build.mjs`. To recreate the latin split:

```sh
pip install fonttools brotli
CORE="U+0020-007E,U+00A0,U+00AB,U+00B7,U+00BB,U+00D7,U+2013-2014,U+2018-201A,U+201C-201E,U+2022,U+2026"
REST="U+00A1-00AA,U+00AC-00B6,U+00B8-00BA,U+00BC-00D6,U+00D8-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-2012,U+2015-2017,U+201B,U+201F-2021,U+2023-2025,U+2027-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD"
pyftsubset readex-pro-latin.woff2 --unicodes="$CORE" --layout-features='*' --flavor=woff2 --output-file=readex-pro-latin-core.woff2
pyftsubset readex-pro-latin.woff2 --unicodes="$REST" --layout-features='*' --flavor=woff2 --output-file=readex-pro-latin-rest.woff2
```
