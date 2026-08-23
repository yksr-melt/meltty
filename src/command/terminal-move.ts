import { execFile } from "node:child_process";
import { promisify } from "node:util";

import type { TTYInfo } from "../process/types";

const execFileAsync = promisify(execFile);

function normalizeTTY(tty: string): string {
  const trimmed = tty.trim();

  if (trimmed.startsWith("/dev/")) {
    return trimmed;
  }

  return `/dev/${trimmed}`;
}

function ttySuffix(tty: string): string {
  return normalizeTTY(tty).replace(/^\/dev\//, "");
}

async function runAppleScript(
  script: string
): Promise<string> {
  const { stdout } = await execFileAsync("osascript", [
    "-e",
    script,
  ]);

  return stdout.trim();
}

async function focusViaITerm(tty: string): Promise<boolean> {
  const suffix = ttySuffix(tty);
  const apps = ["iTerm2", "iTerm"];

  for (const appName of apps) {
    const script = `
tell application "${appName}"
  if not running then
    return "missing"
  end if
  activate
  repeat with aWindow in windows
    repeat with aTab in tabs of aWindow
      repeat with aSession in sessions of aTab
        try
          set sessionTTY to tty of aSession
          if sessionTTY contains "${suffix}" then
            select aWindow
            select aTab
            select aSession
            return "ok"
          end if
        end try
      end repeat
    end repeat
  end repeat
end tell
return "missing"
`;

    try {
      const result = await runAppleScript(script);

      if (result === "ok") {
        return true;
      }
    } catch {
      continue;
    }
  }

  return false;
}

async function focusViaTerminal(tty: string): Promise<boolean> {
  const device = normalizeTTY(tty);
  const script = `
tell application "Terminal"
  if not running then
    return "missing"
  end if
  activate
  repeat with theWindow in windows
    try
      if tty of tab 1 of theWindow contains "${device}" then
        set frontmost of theWindow to true
        return "ok"
      end if
    end try
  end repeat
end tell
return "missing"
`;

  try {
    const result = await runAppleScript(script);

    return result === "ok";
  } catch {
    return false;
  }
}

export async function focusTTY(tty: string): Promise<void> {
  if (await focusViaITerm(tty)) {
    return;
  }

  if (await focusViaTerminal(tty)) {
    return;
  }

  throw new Error(`Terminal window not found for ${tty}`);
}

export function resolveTerminalMoveTTY(
  ttys: TTYInfo[],
  selectedTTY: string | undefined,
  ttyArg?: string
): string | { error: string } {
  const requested = ttyArg?.trim();

  if (requested) {
    const normalized = requested.replace(/^\/dev\//, "");
    const exists = ttys.some((tty) => tty.tty === normalized);

    if (!exists) {
      return { error: `TTY not found: ${requested}` };
    }

    return normalized;
  }

  if (!selectedTTY) {
    return { error: "No TTY selected" };
  }

  return selectedTTY;
}
