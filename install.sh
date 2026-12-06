#!/usr/bin/env bash
# SPDX-FileCopyrightText: 2026 Junctura Contributors
# SPDX-License-Identifier: Apache-2.0
#
# One-command installer for the Junctura DX-OS demo stack.
#
#   curl -fsSL https://raw.githubusercontent.com/vku2-open-source-2026/junctura-dxos/main/install.sh | bash
#
# Only Docker (Engine or Desktop, Compose >= 2.20) is required. Node.js 24 is used when present;
# otherwise a checksum-verified copy is downloaded into .junctura/node inside the install folder.
# Prebuilt Core and Console images from GHCR are used when published for the chosen version;
# otherwise they are built from source.
#
# Optional settings (environment variables):
#   JUNCTURA_DIR=junctura            install folder when downloading the source
#   JUNCTURA_VERSION=v0.6.0          release tag or branch to install (default: latest release)
#   JUNCTURA_PORT=8080               API gateway port
#   JUNCTURA_CONSOLE_PORT=3000       Console port
#   JUNCTURA_PROJECT=junctura        Docker Compose project name (containers and volumes)
#   JUNCTURA_BUILD=1                 always build Core and Console from source
#   JUNCTURA_NODE=portable           always use the downloaded Node.js
set -euo pipefail

REPO="vku2-open-source-2026/junctura-dxos"
IMAGE_PREFIX="ghcr.io/vku2-open-source-2026/junctura"
PORT="${JUNCTURA_PORT:-8080}"
CONSOLE_PORT="${JUNCTURA_CONSOLE_PORT:-3000}"
started=$SECONDS

say() { printf '\033[1;34m==>\033[0m %s\n' "$*"; }
die() { printf '\033[1;31mLỗi:\033[0m %s\n' "$*" >&2; exit 1; }
have() { command -v "$1" >/dev/null 2>&1; }
fetch() { if have curl; then curl -fsSL --retry 3 "$1"; else wget -qO- "$1"; fi; }

# 1. Preflight ---------------------------------------------------------------------------
have docker || die "Chưa có Docker. Cài Docker Engine hoặc Docker Desktop: https://docs.docker.com/get-docker/"
docker info >/dev/null 2>&1 || die "Docker chưa chạy hoặc tài khoản này chưa có quyền dùng Docker."
compose=$(docker compose version --short 2>/dev/null) || die "Thiếu Docker Compose v2 (lệnh 'docker compose')."
IFS=. read -r cmajor cminor _ <<<"${compose#v}"
(( cmajor > 2 || (cmajor == 2 && cminor >= 20) )) || die "Cần Docker Compose >= 2.20 (đang có $compose)."
have curl || have wget || die "Cần curl hoặc wget."
have tar || die "Cần tar."
for p in "$PORT" "$CONSOLE_PORT"; do
  if (exec 3<>"/dev/tcp/127.0.0.1/$p") 2>/dev/null; then
    die "Cổng $p đang bận. Chọn cổng khác, ví dụ: JUNCTURA_PORT=18080 JUNCTURA_CONSOLE_PORT=13000"
  fi
done
mem_kb=$(awk '/MemTotal/ {print $2}' /proc/meminfo 2>/dev/null || echo 0)
(( mem_kb == 0 || mem_kb >= 7500000 )) || say "Cảnh báo: máy có dưới 8 GB RAM, stack có thể khởi động chậm."

# 2. Source ------------------------------------------------------------------------------
script="${BASH_SOURCE[0]:-}"
if [[ -n "$script" && -f "$script" && -f "$(dirname "$script")/compose.yaml" ]]; then
  cd "$(dirname "$script")"
  version="${JUNCTURA_VERSION:-$(git describe --tags --exact-match 2>/dev/null || echo local)}"
  say "Dùng mã nguồn tại $(pwd)"
else
  version="${JUNCTURA_VERSION:-$(fetch "https://api.github.com/repos/$REPO/releases/latest" 2>/dev/null \
    | sed -n 's/.*"tag_name": *"\([^"]*\)".*/\1/p' | head -n1)}" || version=main
  version="${version:-main}"
  dir="${JUNCTURA_DIR:-junctura}"
  if [[ -f "$dir/compose.yaml" ]]; then
    say "Thư mục $dir đã có mã nguồn, dùng lại."
  else
    [[ -e "$dir" ]] && die "Thư mục $dir đã tồn tại nhưng không phải bản Junctura. Đặt JUNCTURA_DIR khác."
    say "Tải Junctura $version"
    case "$version" in v*) ref="refs/tags/$version" ;; *) ref="refs/heads/$version" ;; esac
    mkdir -p "$dir"
    fetch "https://codeload.github.com/$REPO/tar.gz/$ref" | tar -xz --strip-components=1 -C "$dir"
  fi
  cd "$dir"
fi

# 3. Node.js 24 --------------------------------------------------------------------------
node_major=0
have node && node_major=$(node -p 'process.versions.node.split(".")[0]' 2>/dev/null || echo 0)
if [[ "${JUNCTURA_NODE:-}" == portable || "$node_major" != 24 ]]; then
  if [[ -x .junctura/node/bin/node ]]; then
    export PATH="$PWD/.junctura/node/bin:$PATH"
  else
    case "$(uname -s)" in Linux) os=linux ;; Darwin) os=darwin ;; *) die "Hệ điều hành chưa hỗ trợ; trên Windows hãy chạy trong WSL2." ;; esac
    case "$(uname -m)" in x86_64|amd64) arch=x64 ;; aarch64|arm64) arch=arm64 ;; *) die "Kiến trúc CPU $(uname -m) chưa hỗ trợ." ;; esac
    base="https://nodejs.org/dist/latest-v24.x"
    line=$(fetch "$base/SHASUMS256.txt" | grep " node-v24\.[0-9.]*-$os-$arch\.tar\.gz$") || die "Không tải được danh sách Node.js 24."
    file="${line##* }"
    say "Tải $file (dùng riêng cho Junctura)"
    mkdir -p .junctura/node
    fetch "$base/$file" >".junctura/$file"
    sum=$( (sha256sum ".junctura/$file" 2>/dev/null || shasum -a 256 ".junctura/$file") | cut -d' ' -f1)
    [[ "$sum" == "${line%% *}" ]] || { rm -f ".junctura/$file"; die "Sai checksum Node.js."; }
    tar -xzf ".junctura/$file" --strip-components=1 -C .junctura/node && rm -f ".junctura/$file"
    export PATH="$PWD/.junctura/node/bin:$PATH"
  fi
fi
say "Node.js $(node -v)"

# 4. Configuration -----------------------------------------------------------------------
if [[ -f .env ]]; then
  say "Giữ cấu hình .env hiện có."
else
  project="${JUNCTURA_PROJECT:-$(sed -n 's/^name: *//p' compose.yaml | head -n1)}"
  if [[ -n "$(docker volume ls -q --filter "label=com.docker.compose.project=$project")" ]]; then
    die "Máy đã có dữ liệu Docker của project '$project' từ lần cài trước. Cài bên cạnh bằng JUNCTURA_PROJECT=<tên khác> và cổng khác, hoặc vào thư mục cũ để dùng tiếp."
  fi
  node scripts/setup-local.mjs --port "$PORT" --console-port "$CONSOLE_PORT" ${JUNCTURA_PROJECT:+--project "$JUNCTURA_PROJECT"}
fi

prebuilt=0
if [[ "${JUNCTURA_BUILD:-0}" != 1 && "$version" == v* ]] \
  && docker manifest inspect "$IMAGE_PREFIX-core:$version" >/dev/null 2>&1 \
  && docker manifest inspect "$IMAGE_PREFIX-console:$version" >/dev/null 2>&1; then
  prebuilt=1
  grep -q '^JUNCTURA_IMAGE_PREFIX=' .env || printf '\nJUNCTURA_IMAGE_PREFIX=%s\nJUNCTURA_IMAGE_TAG=%s\n' "$IMAGE_PREFIX" "$version" >>.env
fi

# 5. Start and seed ----------------------------------------------------------------------
if (( prebuilt )); then
  say "Tải image dựng sẵn ($version)"
  docker compose --profile console pull --quiet
  say "Khởi động các dịch vụ (lần đầu có thể mất vài phút)"
  docker compose --profile console up --detach --no-build --wait --wait-timeout 900
  for step in directory:provision env:provision local:seed; do say "npm run $step"; npm run --silent "$step"; done
else
  say "Dựng image từ mã nguồn và khởi động (lần đầu có thể mất vài phút)"
  npm run --silent local:bootstrap
fi
npm run --silent healthcheck

console_port=$(sed -n 's/^CONSOLE_PORT=//p' .env | tail -n1)
api_port=$(sed -n 's/^PORT=//p' .env | tail -n1)
elapsed=$((SECONDS - started))
cat <<DONE

  Junctura đã chạy sau $((elapsed / 60)) phút $((elapsed % 60)) giây.

  Console:  http://127.0.0.1:${console_port:-3000}   (tài khoản demo chỉ xem đã điền sẵn)
  API:      http://127.0.0.1:${api_port:-8080}
  Thư mục:  $(pwd)

  Dừng:     cd "$(pwd)" && docker compose --profile console down
  Gỡ hẳn:   cd "$(pwd)" && docker compose --profile console down --volumes
DONE
