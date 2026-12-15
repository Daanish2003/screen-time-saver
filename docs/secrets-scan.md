# One-off git-history secrets scan (issue #52)

Date: 2026-12-15. Scope: every ref in the repository (`git log --all`, 116 commits at scan time, including `research/*`, `integration/*` and `ticket/*` branches).
Tooling: no gitleaks or trufflehog was installed, so the scan used `git log --all -p -G<regex>` and a filename sweep. Method is reproducible with the commands below.

## Checks and results

| Check                                                                                                                                                                            | Result                                                                                  |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Files ever added matching `*.jks`, `*.keystore`, `*.p12`, `*.pem`, `*.key`, `*.env`, `keystore.properties`, `google-services*`, `*secret*`, `*credential*`                       | None                                                                                    |
| High-confidence token patterns (AWS `AKIA...`, PEM private keys, GitHub `ghp_/gho_/ghu_/ghs_/ghr_` tokens, `sk-...` API keys, Slack `xox*-`, Google `AIza...`) added in any diff | None                                                                                    |
| Generic `password/secret/token/api_key = "<literal>"` assignments added in any diff                                                                                              | None (signing passwords are read from env vars or the gitignored `keystore.properties`) |

Conclusion: no secrets found in history; no rotation or history rewrite needed. `keystore.properties`, `*.jks`, `*.key`, `*.p12` are gitignored.

Limits: regex based, so it can miss low-entropy or unusual secrets; binary blobs were not decoded. Re-run a dedicated scanner (gitleaks) before the first public release if the history changes materially.

## Reproduce

```
git log --all --diff-filter=A --name-only --format= | sort -u | grep -iE '\.(jks|keystore|p12|pem|key|env)$|keystore.properties|google-services|secret|credential'
git log --all -p -G'AKIA[0-9A-Z]{16}|BEGIN [A-Z ]*PRIVATE KEY|gh[pousr]_[A-Za-z0-9]{36}|sk-[A-Za-z0-9]{20,}|xox[baprs]-|AIza[0-9A-Za-z_-]{35}'
```
