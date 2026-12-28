---
engine:
  id: bob
  display-name: IBM Bob
  description: IBM Bob Shell in headless mode, on a Bob inference key
  version: "2.1.0"
  experimental: true
  provider:
    name: ibm
  auth:
    - role: api-key
      secret: BOB_API_KEY
  behaviors:
    capabilities:
      tools-allowlist: true # the MCP gateway enforces it; without this gh-aw silently drops every custom MCP server
    supported-env-var-keys:
      - BOB_API_KEY
    manifest:
      files:
        - AGENTS.md
        - .bobignore
      path-prefixes:
        - .bob/
    installation:
      package-manager: npm
      package-name: "@ibm/bob"
      version: "2.1.0"
      step-name: Install Bob Shell
      binary-name: bob
      include-node-setup: true
      verify-command: bob --version
      verify-step-name: Verify Bob Shell
      docs-url: https://bob.ibm.com/docs/shell
    execution:
      command-name: bob
      args:
        - run
        - --format
        - stream-json
        - --trust
        - --accept-license
        - --log-level
        - error
      step-name: Execute Bob Shell
      model-env-var: GH_AW_BOB_MODEL
      mcp-config-env-var: GH_AW_MCP_CONFIG
      write-timestamp: true
    mcp:
      config-path: .bob/mcp.json
      config-adapter: |
        const path = require("path");
        const { loadGatewayContext, filterAndTransformServers, rewriteUrl, writeSecureOutput } = require("./convert_gateway_config_shared.cjs");
        const context = loadGatewayContext({ extraRequiredEnv: ["GITHUB_WORKSPACE"] });
        const servers = filterAndTransformServers(context.servers, context.cliServers, (name, entry) => {
          if (typeof entry.url !== "string") throw new Error(`Bob needs a gateway HTTP URL for MCP server ${name}`);
          // Bob takes a server with a url as Streamable HTTP.
          return { url: rewriteUrl(entry.url, context.urlPrefix), ...(entry.headers ? { headers: entry.headers } : {}) };
        });
        writeSecureOutput(path.join(context.extraEnv.GITHUB_WORKSPACE, ".bob", "mcp.json"), JSON.stringify({ mcpServers: servers }, null, 2));
    harness-script: |
      const { readFileSync } = require("fs");
      const { spawnSync } = require("child_process");

      const [command, ...args] = process.argv.slice(2);
      try {
        const env = { ...process.env };
        if (!env.BOB_API_KEY && env.SECRET_BOB_API_KEY) env.BOB_API_KEY = env.SECRET_BOB_API_KEY;
        if (!env.BOB_API_KEY) throw new Error("the BOB_API_KEY secret is not set");
        if (!env.GH_AW_PROMPT) throw new Error("GH_AW_PROMPT is required");
        // The most a run may spend. See specs/README.md → Settings.
        const { maxBobcoins } = JSON.parse(readFileSync(`${env.GITHUB_WORKSPACE}/settings.json`, "utf8"));
        if (!Number.isInteger(maxBobcoins) || maxBobcoins < 1) throw new Error("settings.json has no valid maxBobcoins");
        args.push("--max-cost", String(maxBobcoins));
        // The prompt goes in on stdin: it is too long, and too private, for a command line.
        const result = spawnSync(command, args, { input: readFileSync(env.GH_AW_PROMPT), stdio: ["pipe", "inherit", "inherit"], env });
        if (result.error) throw result.error;
        if (result.status !== 0) throw new Error(`Bob Shell exited with ${result.signal ?? result.status}`);
      } catch (error) {
        process.stderr.write(`[bob-harness] ${error instanceof Error ? error.message : String(error)}\n`);
        process.exitCode = 1;
      }
    log-parser: |
      function parseLog(logContent) {
        const logEntries = [];
        const mcpFailures = new Set();
        const tools = new Map();
        let text = "";
        let maxTurnsHit = false;
        let calls = 0;
        let status = "";
        const emit = (type, data) => logEntries.push({ type, data: { sourceEngine: "bob", ...data } });
        // Bob streams a message in pieces; they are one message until something else happens.
        const flush = () => {
          if (text.trim()) emit("assistant.message", { content: text });
          text = "";
        };
        for (const line of logContent.split("\n")) {
          if (!line.trimStart().startsWith("{")) {
            if (/^\[bob-harness\] /.test(line)) { flush(); emit("bob.diagnostic", { content: line }); }
            const mcp = line.match(/MCP server ['"]?([^\s'"]+)['"]?.*(?:fail|error)/i);
            if (mcp) mcpFailures.add(mcp[1]);
            continue;
          }
          let record;
          try { record = JSON.parse(line); } catch { continue; }
          if (record.type === "message" && record.role === "assistant") {
            if (record.isReasoning) { flush(); emit("assistant.reasoning", { content: String(record.content ?? "") }); }
            else text += record.content ?? "";
            continue;
          }
          flush();
          if (record.type === "tool_use") {
            calls++;
            tools.set(record.tool_id, record.tool_name);
            emit("tool.execution_start", { toolName: record.tool_name, toolCallId: record.tool_id, input: record.parameters });
          } else if (record.type === "tool_result") {
            emit("tool.execution_complete", {
              toolName: tools.get(record.tool_id), toolCallId: record.tool_id, success: record.status === "success",
              output: record.output ?? record.error,
            });
          } else if (record.type === "error") {
            if (/turn/i.test(String(record.message))) maxTurnsHit = true;
            emit("bob.diagnostic", { content: String(record.message ?? ""), severity: record.severity });
          } else if (record.type === "result") {
            status = String(record.status ?? "");
            const s = record.stats ?? {};
            emit("session.result", { status, usage: { input_tokens: s.input_tokens, output_tokens: s.output_tokens, cache_read_input_tokens: s.cache_read_tokens } });
          }
        }
        flush();
        return { markdown: `**Bob:** ${status || "no result"} · **Tool calls:** ${calls}`, logEntries, mcpFailures: [...mcpFailures], maxTurnsHit };
      }
---

<!--
IBM Bob as a gh-aw engine. Import this file and set `engine: { id: bob }`.
It needs the `BOB_API_KEY` secret (an Inference key from bob.ibm.com) and `bob.ibm.com` hosts in `network.allowed`.
Modelled on GitHub's own shared/cursor.md. Bob picks its model itself; `settings.json` caps a run in Bobcoins.
-->
