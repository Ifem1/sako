#!/usr/bin/env bash
# Locked, path-normalized build of the protected settlement WASM.
set -euo pipefail

contract_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)"
repo_dir="$(cd -- "$contract_dir/.." && pwd -P)"
cargo_home="${CARGO_HOME:-$HOME/.cargo}"
mkdir -p -- "$cargo_home"
export CARGO_HOME="$(cd -- "$cargo_home" && pwd -P)"
unset CARGO_ENCODED_RUSTFLAGS
export RUSTFLAGS="--remap-path-prefix=$CARGO_HOME=/sako-cargo --remap-path-prefix=$repo_dir=/sako-source"

cd -- "$repo_dir"
cargo +1.90.0 build --release --target wasm32v1-none --locked --manifest-path contract-v2/Cargo.toml "$@"

