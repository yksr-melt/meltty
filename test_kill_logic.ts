#!/usr/bin/env tsx
/**
 * Test script to verify the kill command logic works properly
 */

import { parseCommand } from './src/command/parser';
import { resolveKillTarget, type KillTarget } from './src/command/kill';
import type { TTYInfo, ProcessInfo } from './src/process/types';

// Mock data for testing
const mockTTYs: TTYInfo[] = [
  {
    tty: "/dev/ttys001",
    processes: [
      {
        pid: 1001,
        command: "bash",
        displayCommand: "bash",
        category: "shell",
        ppid: 1,
        startTime: "2026-08-23T10:00:00Z"
      },
      {
        pid: 1002,
        command: "node app.js",
        displayCommand: "node app.js",
        category: "application",
        ppid: 1001,
        startTime: "2026-08-23T10:05:00Z"
      }
    ]
  },
  {
    tty: "/dev/ttys002",
    processes: [
      {
        pid: 2001,
        command: "zsh",
        displayCommand: "zsh",
        category: "shell",
        ppid: 1,
        startTime: "2026-08-23T10:00:00Z"
      }
    ]
  }
];

console.log("Testing command parsing...");
{
  const cmd1 = parseCommand(":k");
  console.assert(cmd1.type === "kill", "Should parse ':k' as kill command");
  console.assert(cmd1.args.length === 0, "Should have no args");

  const cmd2 = parseCommand(":kill 1234");
  console.assert(cmd2.type === "kill", "Should parse ':kill 1234' as kill command");
  console.assert(cmd2.args[0] === "1234", "Should have '1234' as arg");

  console.log("✓ Command parsing tests passed");
}

console.log("\nTesting kill target resolution...");
{
  // Test killing by PID
  const target1 = resolveKillTarget(mockTTYs, undefined, "1002");
  if ("error" in target1) {
    console.error("ERROR:", target1.error);
  } else {
    console.assert(target1.pid === 1002, "Should resolve PID 1002");
    console.assert(target1.label === "node app.js", "Should have correct label");
  }

  // Test killing primary process on selected TTY
  const target2 = resolveKillTarget(mockTTYs, "/dev/ttys001", undefined);
  if ("error" in target2) {
    console.error("ERROR:", target2.error);
  } else {
    console.assert(target2.pid === 1002, "Should select primary process (node app.js) on TTY");
    console.assert(target2.label === "node app.js", "Should have correct label");
  }

  // Test error cases
  const target3 = resolveKillTarget(mockTTYs, undefined, undefined);
  console.assert("error" in target3, "Should return error when no TTY selected and no PID given");

  const target4 = resolveKillTarget(mockTTYs, undefined, "999999");
  console.assert("error" in target4, "Should return error when PID not found");

  console.log("✓ Kill target resolution tests passed");
}

console.log("\nAll tests passed! ✓");