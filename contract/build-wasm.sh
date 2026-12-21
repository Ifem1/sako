#!/usr/bin/env bash
# Reproduce V1's original deployed bytes. This does not deploy or sign anything.
set -euo pipefail
contract_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)"
repo_dir="$(cd -- "$contract_dir/.." && pwd -P)"
cargo_home="${CARGO_HOME:-$HOME/.cargo}"
mkdir -p -- "$cargo_home"
export CARGO_HOME="$(cd -- "$cargo_home" && pwd -P)"
unset CARGO_ENCODED_RUSTFLAGS
# The original build embedded its dependency paths in panic location strings.
export RUSTFLAGS="--remap-path-prefix=$CARGO_HOME=/home/agent/.cargo"
cd -- "$repo_dir"
cargo +1.90.0 build --release --target wasm32v1-none --locked --manifest-path contract/Cargo.toml
echo "d4c9186bc371e9cd571406b488deadb43cd84a5062af34c65857e1e3e1204f98  ${CARGO_TARGET_DIR:-$contract_dir/target}/wasm32v1-none/release/sako.wasm" | sha256sum -c -
