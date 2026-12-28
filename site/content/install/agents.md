---
title: Connect a coding agent
summary: Let Claude Code, Codex, Cursor or VS Code read and edit the designs you have open.
nav: Coding agents
---

An agent and a person work on the same files. When an agent edits a design, your canvas updates while you watch, and the change is an ordinary diff.

## Start the workspace first

The agent talks to your running workspace, so keep this open in a terminal:

```sh
npm run uidx
```

## Connect

Setup already wrote `.mcp.json` at the root of your project. Some tools read that file, and others need the same three lines in their own place.

::: tabs
== Claude Code
Nothing to add. Start it in your project folder and approve the `uidx` server when it asks. To check the connection, run:

```sh
claude mcp list
```
== VS Code
Current versions read `.mcp.json` at the root of the workspace. Open the project folder and trust the server when VS Code asks.
== Cursor
Create `.cursor/mcp.json`:

```json
{
  "mcpServers": {
    "uidx": {
      "type": "stdio",
      "command": "npm",
      "args": ["run", "--silent", "uidx:mcp"]
    }
  }
}
```
== Codex
Create `.codex/config.toml` in the project. Codex only reads it in projects you've marked as trusted.

```toml
[mcp_servers.uidx]
command = "npm"
args = ["run", "--silent", "uidx:mcp"]
```
== Another tool
Any MCP client can use the same command from the project folder:

```sh
npm run --silent uidx:mcp
```

Clients that prefer HTTP can use `http://localhost:4400/mcp` while the workspace is running.
:::

## Try it

Select something on the canvas, then ask:

> Make the selected card's corners softer, using a radius token. Then render it and check it still looks right.

The agent can see what you've selected, so "this" and "the selected card" work.

## What an agent can do

| Tool | Use |
| --- | --- |
| `uidx_selection` | See what you have selected |
| `uidx_read`, `uidx_search` | Read part of a page, or find something |
| `uidx_apply`, `uidx_eval` | Edit one thing, or many at once |
| `uidx_create`, `uidx_intent` | Add a page, or write its description |
| `uidx_render` | Draw a page as a picture and look at it |
| `uidx_audit` | Check every page for problems |

An agent with a terminal doesn't need MCP at all. The [commands](/reference/commands/) do the same work.

## Skills

Setup also installs four short skill files in `.agents/skills` and `.claude/skills`. They teach the agent the file format, how to work with a running workspace, and how to document a component. Edit them to add your team's own rules. uidx never overwrites a skill folder that exists.
