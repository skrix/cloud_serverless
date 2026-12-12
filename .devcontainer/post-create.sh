#!/usr/bin/env bash
# Runs once after the devcontainer is created (postCreateCommand).
set -euo pipefail

# claude-code (https://code.claude.com/docs/en/quickstart#step-1-install-claude-code)
curl -fsSL https://claude.ai/install.sh | bash
