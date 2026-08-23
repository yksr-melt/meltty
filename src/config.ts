import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import type { MelttySettings } from "./process/types";
import { getThemeNames } from "./ui/theme";

const VALID_INTERVALS = [250, 500, 1000, 2000, 5000];

export const DEFAULT_SETTINGS: MelttySettings = {
  updateInterval: 1000,
  theme: "Default",
  showShellProcesses: false,
  showLoginProcesses: false,
  showFullCommand: false,
  compactMode: false,
};

function configPath(): string {
  const configHome =
    process.env.XDG_CONFIG_HOME ??
    path.join(os.homedir(), ".config");

  return path.join(configHome, "meltty", "settings.json");
}

function normalizeSettings(
  raw: Partial<MelttySettings>
): MelttySettings {
  const themeNames = getThemeNames();

  return {
    updateInterval: VALID_INTERVALS.includes(
      raw.updateInterval ?? 0
    )
      ? (raw.updateInterval as number)
      : DEFAULT_SETTINGS.updateInterval,
    theme:
      raw.theme && themeNames.includes(raw.theme)
        ? raw.theme
        : DEFAULT_SETTINGS.theme,
    showShellProcesses:
      raw.showShellProcesses ??
      DEFAULT_SETTINGS.showShellProcesses,
    showLoginProcesses:
      raw.showLoginProcesses ??
      DEFAULT_SETTINGS.showLoginProcesses,
    showFullCommand:
      raw.showFullCommand ?? DEFAULT_SETTINGS.showFullCommand,
    compactMode:
      raw.compactMode ?? DEFAULT_SETTINGS.compactMode,
  };
}

export function loadSettings(): MelttySettings {
  try {
    const filePath = configPath();
    const content = fs.readFileSync(filePath, "utf8");
    const parsed = JSON.parse(content) as Partial<MelttySettings>;

    return normalizeSettings(parsed);
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(
  settings: MelttySettings
): void {
  const filePath = configPath();
  const directory = path.dirname(filePath);

  fs.mkdirSync(directory, { recursive: true });
  fs.writeFileSync(
    filePath,
    `${JSON.stringify(settings, null, 2)}\n`,
    "utf8"
  );
}
