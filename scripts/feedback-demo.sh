#!/bin/sh
# Run from the repository root. The MCP host owns stdio in client mode.
set -eu
case "${1-}" in
  "")
    export WR_FEEDBACK_DEMO=true
    export API_HOST=127.0.0.1 PORT=4747
    export API_URL=http://127.0.0.1:4747 FRONTEND_URL=http://127.0.0.1:3000
    exec pnpm dev:feedback
    ;;
  mcp)
    exec node --env-file-if-exists=.env node_modules/agentation-mcp/dist/cli.js \
      server --mcp-only --http-url http://127.0.0.1:4747/api/v1/agentation
    ;;
  *) exit 2 ;;
esac
