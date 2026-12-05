---
type: "Page"
title: "3. Source acquisition: freeze once, identical per lane"
description: "Mac, network acquisition only; source review required:"
sources: 
  - resource: "sources/pjsip-build-guide.md"
    id: "pjsip-build-guide-6"
    title: "3. Source acquisition: freeze once, identical per lane"
  - resource: "sources/revision-input.md"
    id: "revision-3-source-acquisition-freeze-once-identical-per-lane"
    title: "EVOLVE-NATENV-WITH-5OS"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-content-sha256: "4944215edc6bba7794ce33c33a4bf75ce8fd8a6e35b960bb8036c2748a82a182"
x-requires: [pages/pjsip-build-guide/2-host-guest-prerequisite-verification-not-vm-rebuild]
x-source-alias: "sources/pjsip-build-guide.md"
x-source-span: "98-144"
x-topic: "pjsip-build-guide"
---
## 3. Source acquisition: freeze once, identical per lane
Mac, network acquisition only; source review required:
```bash
cd "$KIT"
git clone --no-checkout https://github.com/pjsip/pjproject.git cache/pjproject
cd cache/pjproject
git fetch --tags origin
git checkout --detach refs/tags/2.17
git status --porcelain                         # MUST empty
BASE=$(git rev-parse HEAD)
TREE=$(git rev-parse HEAD^{tree})
printf 'pjsip_tag=2.17\npjsip_commit=%s\nsource_tree=%s\n' "$BASE" "$TREE" > "$KIT/locks/$RUN.source.env"
git show -s --format=fuller HEAD > "$KIT/locks/$RUN.commit.txt"
git tag -v 2.17                                # only if tag signed; absence is disclosed, not fabricated verification
```
The freeze applies identically to all five lanes: Linux x86_64 GNU, Linux ARM64 GNU, macOS ARM64, Windows x86_64 MSVC, and Windows ARM64 MSVC. PJSIP 2.17 `aconfigure.ac` handles both `aarch64*` and `arm64*`; no source patch is needed to add the ARM64 POSIX lane. Tag signature absence needn't make source unavailable, but trust route must be explicitly approved (official repository HTTPS + independently reviewed SHA etc.). Do not `set -e`-ignore signature failure then report signed. `git checkout` above changes only acquisition cache. Fresh per-lane sources exported by `git archive`; PJSIP configure script supplied, no autoconf regeneration needed. Source-vs-generated-file checks become recorded lane delta.

Patch lane (if deploying, mandatory advisory review first):
```bash
# At cache/pjproject, approved source branch only; source patch dependencies reviewed.
git switch -c "pj217-approved-$RUN" "$BASE"
git fetch origin master
# Example VERIFIED Service-Route fix; not complete security patchset:
git show --stat acc03b57cef7a7d31b8e1f5b9117437d7e87c591
git cherry-pick -x acc03b57cef7a7d31b8e1f5b9117437d7e87c591
# Conflict? STOP; cherry-pick --abort; obtain/review correct backport; never guessed source edits.
# Apply remaining reviewed fixes in dependency order; each source/hash/regression recorded.
BASE=$(git rev-parse HEAD); TREE=$(git rev-parse HEAD^{tree})
printf 'pjsip_base_tag=2.17\npjsip_commit=%s\nsource_tree=%s\n' "$BASE" "$TREE" > "$KIT/locks/$RUN.source.env"
```
`pjsip_commit` final approved local/source commit; `source_tree` before generated config_site/configure files. Patch-file SHA/order/advisory dispositions retained. Version string may remain 2.17 after backports; never distinguish patches via version alone. Source tree identifier is provenance assertion, not proof binary corresponds; retain build inputs/logs/hashes to audit.

Export:
```bash
git archive HEAD | tar -xf - -C "$KIT/input/$RUN/pjproject"
cd "$KIT"
curl -fL --retry 3 https://downloads.xiph.org/releases/opus/opus-1.4.tar.gz -o cache/opus-1.4.tar.gz
printf '%s  %s\n' c9b32b4253be5ae63d1ff16eea06b94b5f0f2951b7a02aceef58e3a3ce49c51f cache/opus-1.4.tar.gz | shasum -a 256 -c -
tar -xzf cache/opus-1.4.tar.gz --strip-components=1 -C "input/$RUN/opus"
cp -R lane config probe "input/$RUN/kit/"
cp "locks/$RUN.source.env" "input/$RUN/source.env"
# Copy reviewed advisory dispositions/patch hashes/source version record too, if present.
COPYFILE_DISABLE=1 tar -czf "out/$RUN-input.tar.gz" -C "input/$RUN" .
shasum -a 256 "out/$RUN-input.tar.gz" > "locks/$RUN-input.sha256"
```
The pinned codec source is Opus 1.4; its publisher SHA-256 is `c9b32b4253be5ae63d1ff16eea06b94b5f0f2951b7a02aceef58e3a3ce49c51f`, matching every lane's build script. Do not assume the system Opus version is identical across OS. GNU POSIX builds use the same Opus source with static PIC; Windows CMake builds a static `/MD` Opus. Source header/ABI/backend/options may differ per OS by design; source version and logical required capabilities stay matched.

[^pjsip-build-guide-6]

[^pjsip-build-guide-6]: 3. Source acquisition: freeze once, identical per lane — sources/pjsip-build-guide.md, lines 98-144.
