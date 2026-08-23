import blessed from "neo-blessed";

import { saveSettings } from "../config";
import type { MelttySettings } from "../process/types";
import {
  getTheme,
  getThemeNames,
} from "./theme";

const intervals = [
  250,
  500,
  1000,
  2000,
  5000,
];

export function showSettings(
  screen: any,
  settings: MelttySettings,
  themeName: string,
  onSave: (settings: MelttySettings) => void
) {
  const theme = getTheme(themeName);
  const themes = getThemeNames();
  const draft: MelttySettings = {
    ...settings,
  };

  const box = blessed.list({
    parent: screen,
    top: 2,
    left: "center",
    width: "76%",
    height: "70%",
    border: {
      type: "line",
    },
    label: " Settings ",
    keys: true,
    vi: true,
    mouse: true,

    style: {
      fg: theme.fg,
      bg: theme.bg,

      border: {
        fg: theme.border,
      },

      item: {
        fg: theme.fg,
        bg: theme.bg,
      },

      selected: {
        fg: theme.selectedFg,
        bg: theme.selectedBg,
      },
    },
  });

  function renderItems(selectedIndex = box.selected) {
    const currentTheme = getTheme(draft.theme);

    box.style = {
      fg: currentTheme.fg,
      bg: currentTheme.bg,
      border: {
        fg: currentTheme.border,
      },
      item: {
        fg: currentTheme.fg,
        bg: currentTheme.bg,
      },
      selected: {
        fg: currentTheme.selectedFg,
        bg: currentTheme.selectedBg,
      },
    };

    const items = [
      `Update interval: ${draft.updateInterval}ms`,
      `Theme: ${draft.theme}`,
      `Show shell processes: ${draft.showShellProcesses ? "on" : "off"}`,
      `Show login processes: ${draft.showLoginProcesses ? "on" : "off"}`,
      `Show full command: ${draft.showFullCommand ? "on" : "off"}`,
      `Compact mode: ${draft.compactMode ? "on" : "off"}`,
      "Save and close",
    ];

    box.setItems(items);
    box.select(Math.max(0, selectedIndex));
    screen.render();
  }

  function saveAndClose() {
    saveSettings(draft);
    box.destroy();
    onSave(draft);
  }

  box.key("escape", saveAndClose);
  box.key("q", saveAndClose);

  box.on("select", (_item: unknown, index: number) => {
    if (index === 0) {
      const currentIndex = intervals.indexOf(draft.updateInterval);
      draft.updateInterval =
        intervals[(currentIndex + 1) % intervals.length] ??
        intervals[2];
      renderItems(index);
      return;
    }

    if (index === 1) {
      const currentIndex = themes.indexOf(draft.theme);
      draft.theme =
        themes[(currentIndex + 1) % themes.length] ??
        "Default";
      renderItems(index);
      return;
    }

    if (index === 2) {
      draft.showShellProcesses = !draft.showShellProcesses;
      renderItems(index);
      return;
    }

    if (index === 3) {
      draft.showLoginProcesses = !draft.showLoginProcesses;
      renderItems(index);
      return;
    }

    if (index === 4) {
      draft.showFullCommand = !draft.showFullCommand;
      renderItems(index);
      return;
    }

    if (index === 5) {
      draft.compactMode = !draft.compactMode;
      renderItems(index);
      return;
    }

    if (index === 6) {
      saveAndClose();
    }
  });

  renderItems(0);
  box.focus();
}
