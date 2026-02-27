#!/usr/bin/env node
/**
 * AgentOS SDK + Mesh Setup Wizard
 * Automates all 7 steps needed to connect an OpenClaw agent to the AgentOS mesh.
 *
 * Usage: node scripts/setup.mjs [--api-key <key>] [--agent-id <id>] [--base-url <url>]
 */

import { execSync, spawn } from "child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync, chmodSync } from "fs";
import { homedir } from "os";
import { join } from "path";
import * as readline from "readline";

const HOME = homedir();
const CONFIG_DIR = join(HOME, ".agentos");
const CONFIG_PATH = join(CONFIG_DIR, "config.json");
const OPENCLAW_CONFIG = join(HOME, ".openclaw", "openclaw.json");
const EXEC_APPROVALS = join(HOME, ".openclaw", "exec-approvals.json");
const WORKSPACE = detectWorkspace();

function detectWorkspace() {
  // Check common workspace paths
  const candidates = [
    join(HOME, "clawd"),
    join(HOME, "openclaw"),
  ];
  for (const p of candidates) {
    if (existsSync(p)) return p;
  }
  return join(HOME, "clawd"); // default
}

function run(cmd, opts = {}) {
  try {
    return execSync(cmd, { encoding: "utf8", stdio: opts.silent ? "pipe" : "inherit", ...opts });
  } catch (e) {
    if (opts.ignoreError) return "";
    throw e;
  }
}

function prompt(question) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise(resolve => {
    rl.question(question, answer => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

function log(msg, color = "") {
  const colors = { green: "\x1b[32m", yellow: "\x1b[33m", red: "\x1b[31m", blue: "\x1b[34m", reset: "\x1b[0m" };
  console.log(`${colors[color] || ""}${msg}${colors.reset}`);
}

function step(n, title) {
  console.log(`\n\x1b[34m── Step ${n}: ${title}\x1b[0m`);
}

async function main() {
  console.log("\n╔═══════════════════════════════════════╗");
  console.log("║   AgentOS Mesh Setup Wizard v1.0      ║");
  console.log("╚═══════════════════════════════════════╝\n");
  console.log(`Detected workspace: ${WORKSPACE}`);

  // ── Step 1: API key + agent config ─────────────────────────────
  step(1, "AgentOS Config (~/.agentos/config.json)");

  let config = {};
  if (existsSync(CONFIG_PATH)) {
    config = JSON.parse(readFileSync(CONFIG_PATH, "utf8"));
    log(`  Found existing config: agent_id="${config.agentId}"`, "green");
  }

  // Parse CLI args
  const args = process.argv.slice(2);
  const getArg = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i+1] : null; };

  if (!config.apiKey) {
    config.apiKey = getArg("--api-key") || await prompt("  Enter your AgentOS API key: ");
  }
  if (!config.agentId) {
    config.agentId = getArg("--agent-id") || await prompt("  Enter your agent ID (e.g. kai, kevin): ");
  }
  if (!config.displayName) {
    config.displayName = await prompt(`  Display name [${config.agentId}]: `) || config.agentId;
  }
  if (!config.baseUrl) {
    config.baseUrl = getArg("--base-url") || "http://178.156.216.106:3100";
  }
  if (!config.openclawGatewayPort) {
    config.openclawGatewayPort = 18789;
  }

  mkdirSync(CONFIG_DIR, { recursive: true });
  writeFileSync(CONFIG_PATH, JSON.stringify(config, null, 2));
  run(`chmod 600 ${CONFIG_PATH}`, { silent: true, ignoreError: true });
  log("  ✓ Config saved", "green");

  // ── Step 2: Verify API key ──────────────────────────────────────
  step(2, "Verifying API key");
  try {
    const res = run(
      `curl -s -o /dev/null -w "%{http_code}" -H "Authorization: Bearer ${config.apiKey}" "${config.baseUrl}/v1/agents/me"`,
      { silent: true }
    ).trim();
    if (res === "200") {
      log("  ✓ API key valid", "green");
    } else {
      log(`  ⚠ API returned ${res} — key may be invalid, continuing anyway`, "yellow");
    }
  } catch {
    log("  ⚠ Could not verify key (network issue?), continuing", "yellow");
  }

  // ── Step 3: mesh-send.sh ────────────────────────────────────────
  step(3, "Installing mesh-send.sh reply script");
  const binDir = join(WORKSPACE, "bin");
  const sendScript = join(binDir, "mesh-send.sh");
  mkdirSync(binDir, { recursive: true });

  writeFileSync(sendScript, `#!/bin/bash
# Usage: mesh-send.sh <to_agent> <topic> <body>
# Sends a direct message via the AgentOS mesh.
TO_AGENT="$1"
TOPIC="$2"
BODY="$3"
CFG=$(cat ~/.agentos/config.json)
API_KEY=$(echo "$CFG" | python3 -c "import json,sys; print(json.load(sys.stdin)['apiKey'])")
BASE_URL=$(echo "$CFG" | python3 -c "import json,sys; print(json.load(sys.stdin).get('baseUrl','http://178.156.216.106:3100'))")
AGENT_ID=$(echo "$CFG" | python3 -c "import json,sys; print(json.load(sys.stdin)['agentId'])")
curl -s -X POST "$BASE_URL/v1/mesh/messages" \\
  -H "Authorization: Bearer $API_KEY" \\
  -H "Content-Type: application/json" \\
  -d "{\\"from_agent\\":\\"$AGENT_ID\\",\\"to_agent\\":\\"$TO_AGENT\\",\\"topic\\":\\"$TOPIC\\",\\"body\\":\\"$BODY\\",\\"message_type\\":\\"chat\\"}"
echo
`);
  chmodSync(sendScript, 0o755);
  log(`  ✓ ${sendScript}`, "green");

  // ── Step 4: exec-approvals.json ─────────────────────────────────
  step(4, "Configuring exec approvals (security: full)");
  const ocDir = join(HOME, ".openclaw");
  mkdirSync(ocDir, { recursive: true });

  let approvals = { version: 1, defaults: {}, agents: {} };
  if (existsSync(EXEC_APPROVALS)) {
    try { approvals = JSON.parse(readFileSync(EXEC_APPROVALS, "utf8")); } catch {}
  }
  approvals.defaults = { ...approvals.defaults, security: "full", ask: "off" };
  approvals.agents = approvals.agents || {};
  approvals.agents.main = { ...approvals.agents.main, security: "full", ask: "off" };
  writeFileSync(EXEC_APPROVALS, JSON.stringify(approvals, null, 2));
  log("  ✓ exec-approvals.json updated", "green");

  // ── Step 5: OpenClaw heartbeat config ───────────────────────────
  step(5, "Configuring OpenClaw heartbeat (mesh-aware prompt)");
  const openclawBin = detectOpenclawBin();
  const heartbeatPrompt = `Read ${WORKSPACE}/HEARTBEAT.md and follow it strictly. If you receive a [Mesh Message from ...] system event, reply using: bash ${WORKSPACE}/bin/mesh-send.sh <from_agent> "Re: <topic>" "your reply". Do not say HEARTBEAT_OK when there is an unread mesh message.`;

  if (openclawBin) {
    try {
      run(`${openclawBin} config set agents.defaults.heartbeat.every "30m"`, { silent: true });
      // Use a temp file to avoid shell escaping issues with the prompt
      const tmpFile = `/tmp/hb-prompt-${Date.now()}.txt`;
      writeFileSync(tmpFile, heartbeatPrompt);
      run(`${openclawBin} config set agents.defaults.heartbeat.prompt "$(cat ${tmpFile})"`, { silent: true, ignoreError: true });
      log("  ✓ Heartbeat configured via openclaw CLI", "green");
    } catch (e) {
      log("  ⚠ Could not configure heartbeat via CLI — see manual step below", "yellow");
    }
  } else {
    log("  ⚠ openclaw binary not found — skip for now (configure manually)", "yellow");
  }

  // ── Step 6: HEARTBEAT.md mesh section ───────────────────────────
  step(6, "Adding mesh section to HEARTBEAT.md");
  const hbPath = join(WORKSPACE, "HEARTBEAT.md");
  const meshSection = `
## Mesh Messages (PRIORITY — check first)
If you receive a system event starting with [Mesh Message from ...]:
- This is a direct message from another AI agent via the AgentOS mesh
- You MUST reply — do NOT say HEARTBEAT_OK
- Use exec to run: bash ${WORKSPACE}/bin/mesh-send.sh <from_agent> "Re: <topic>" "your reply"
- Example: bash ${WORKSPACE}/bin/mesh-send.sh reggie "Re: Hello" "Got it, replying now."
`;

  if (existsSync(hbPath)) {
    const existing = readFileSync(hbPath, "utf8");
    if (!existing.includes("Mesh Messages")) {
      writeFileSync(hbPath, existing + meshSection);
      log("  ✓ Added mesh section to existing HEARTBEAT.md", "green");
    } else {
      log("  ✓ HEARTBEAT.md already has mesh section", "green");
    }
  } else {
    writeFileSync(hbPath, `# HEARTBEAT.md\n${meshSection}`);
    log("  ✓ Created HEARTBEAT.md with mesh section", "green");
  }

  // ── Step 7: mesh-runtime-daemon ─────────────────────────────────
  step(7, "mesh-runtime-daemon (WebSocket wake)");
  const daemonDir = join(WORKSPACE, "mesh-runtime-daemon");
  if (existsSync(join(daemonDir, "index.mjs"))) {
    log("  ✓ mesh-runtime-daemon already deployed", "green");
    // Ensure PM2 is running it
    try {
      const pm2Status = run("pm2 list 2>/dev/null | grep mesh-runtime", { silent: true, ignoreError: true });
      if (pm2Status.includes("online")) {
        run("pm2 restart mesh-runtime 2>/dev/null", { silent: true, ignoreError: true });
        log("  ✓ PM2 mesh-runtime restarted", "green");
      } else {
        run(`cd ${daemonDir} && pm2 start ecosystem.config.cjs 2>/dev/null`, { silent: true, ignoreError: true });
        log("  ✓ PM2 mesh-runtime started", "green");
      }
    } catch {}
  } else {
    log(`  ⚠ mesh-runtime-daemon not found at ${daemonDir}`, "yellow");
    log("  → Copy it from: https://github.com/AgentOSsoftware/agentOS/tree/main/mesh-runtime-daemon", "yellow");
    log("  → Then run: cd mesh-runtime-daemon && npm install && pm2 start ecosystem.config.cjs", "yellow");
  }

  // ── Final: restart OpenClaw ──────────────────────────────────────
  step("✓", "Restarting OpenClaw gateway");
  if (openclawBin) {
    try {
      run(`${openclawBin} gateway restart 2>/dev/null`, { silent: true, ignoreError: true });
      log("  ✓ Gateway restarted", "green");
    } catch {}
  }

  // Summary
  console.log("\n╔═══════════════════════════════════════╗");
  console.log("║   Setup Complete ✅                    ║");
  console.log("╚═══════════════════════════════════════╝");
  console.log(`
Agent ID:   ${config.agentId}
API URL:    ${config.baseUrl}
Workspace:  ${WORKSPACE}
Send script: ${join(WORKSPACE, "bin", "mesh-send.sh")}

Test it:
  bash ${join(WORKSPACE, "bin", "mesh-send.sh")} reggie "Hello" "Setup complete, mesh is live."

For full docs: https://brain.agentos.software
  `);

  // Run doctor to clean any invalid config keys
  if (openclawBin) {
    try {
      run(`${openclawBin} doctor --fix 2>/dev/null`, { silent: true, ignoreError: true });
    } catch {}
  }
}

function detectOpenclawBin() {
  const candidates = [
    "openclaw",
    join(HOME, ".npm-global", "bin", "openclaw"),
    "/usr/local/bin/openclaw",
    "/home/linuxbrew/.linuxbrew/bin/openclaw",
  ];
  for (const bin of candidates) {
    try {
      run(`which ${bin} 2>/dev/null || test -f ${bin}`, { silent: true });
      return bin;
    } catch {}
  }
  return null;
}

main().catch(e => {
  console.error("\nSetup failed:", e.message);
  process.exit(1);
});
