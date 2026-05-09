#!/bin/bash
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
CODEX_BIN="$(which codex 2>/dev/null)"

if [ -z "$CODEX_BIN" ]; then
  echo "Error: codex not found in PATH"
  exit 1
fi

echo "=== Codex Chat Proxy Installer ==="
echo ""

# Create wrapper
WRAPPER="${CODEX_BIN}-with-proxy"
cat > "$WRAPPER" << 'WRAPPER_EOF'
#!/bin/bash
SCRIPT_DIR="__SCRIPT_DIR__"
PROXY_PORT="__PROXY_PORT__"

# Start proxy if not running
if ! lsof -i :$PROXY_PORT -sTCP:LISTEN >/dev/null 2>&1; then
  API_KEY="__API_KEY__" nohup node "$SCRIPT_DIR/proxy.mjs" >/dev/null 2>&1 &
  sleep 2
fi

exec codex "$@"
WRAPPER_EOF

sed -i "s|__SCRIPT_DIR__|$SCRIPT_DIR|g" "$WRAPPER"
sed -i "s|__PROXY_PORT__|9090|g" "$WRAPPER"
sed -i "s|__API_KEY__|$(grep -o '"apiKey": *"[^"]*"' "$SCRIPT_DIR/config.json" | cut -d'"' -f4)|g" "$WRAPPER"
chmod +x "$WRAPPER"

echo "[OK] Created wrapper: $WRAPPER"
echo ""
echo "Usage: $WRAPPER \"your prompt\""
echo "Or alias it: alias codex='$WRAPPER'"
