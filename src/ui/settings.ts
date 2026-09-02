import blessed from "neo-blessed";

import { saveSettings } from "../config";
import type { MelttySettings } from "../process/types";
import {
  COLOR_PALETTE,
  getThemeNames,
  resolveTheme,
  THEME_COLOR_FIELDS,
  type Theme,
} from "./theme";

const intervals = [
  250,
  500,
  1000,
  2000,
  5000,
];

function cloneOverrides(
  overrides: MelttySettings["themeOverrides"]
): MelttySettings["themeOverrides"] {
  const clone: MelttySettings["themeOverrides"] = {};

  for (const [name, value] of Object.entries(overrides)) {
    clone[name] = { ...value };
  }

  return clone;
}

export function showSettings(
  screen: any,
  settings: MelttySettings,
  onSave: (settings: MelttySettings) => void
) {
  const themes = getThemeNames();
  const draft: MelttySettings = {
    ...settings,
    themeOverrides: cloneOverrides(settings.themeOverrides),
  };

  function currentTheme(): Theme {
    return resolveTheme(draft.theme, draft.themeOverrides);
  }

  function boxStyle(theme: Theme) {
    return {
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
    };
  }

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
    style: boxStyle(currentTheme()),
  });

  const colorBox = blessed.list({
    parent: screen,
    top: 2,
    left: "center",
    width: "76%",
    height: "70%",
    border: {
      type: "line",
    },
    label: " Theme Colors ",
    keys: true,
    vi: true,
    mouse: true,
    hidden: true,
    style: boxStyle(currentTheme()),
  });

  function renderItems(selectedIndex = box.selected) {
    box.style = boxStyle(currentTheme());

    const items = [
      `Update interval: ${draft.updateInterval}ms`,
      `Theme: ${draft.theme}`,
      `Edit theme colors`,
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

  function renderColorItems(selectedIndex = colorBox.selected) {
    const theme = currentTheme();

    colorBox.style = boxStyle(theme);
    colorBox.setLabel(` Theme Colors: ${draft.theme} `);

    const items = [
      ...THEME_COLOR_FIELDS.map(
        ({ key, label }) => `${label}: ${theme[key]}`
      ),
      "Reset to theme defaults",
      "Back",
    ];

    colorBox.setItems(items);
    colorBox.select(Math.max(0, selectedIndex));
    screen.render();
  }

  function openColorEditor() {
    box.hide();
    colorBox.show();
    renderColorItems(0);
    colorBox.focus();
  }

  function closeColorEditor() {
    colorBox.hide();
    box.show();
    renderItems(2);
    box.focus();
  }

  function saveAndClose() {
    saveSettings(draft);
    box.destroy();
    colorBox.destroy();
    onSave(draft);
  }

  box.key("escape", saveAndClose);
  box.key("q", saveAndClose);

  colorBox.key("escape", closeColorEditor);
  colorBox.key("q", closeColorEditor);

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
      openColorEditor();
      return;
    }

    if (index === 3) {
      draft.showShellProcesses = !draft.showShellProcesses;
      renderItems(index);
      return;
    }

    if (index === 4) {
      draft.showLoginProcesses = !draft.showLoginProcesses;
      renderItems(index);
      return;
    }

    if (index === 5) {
      draft.showFullCommand = !draft.showFullCommand;
      renderItems(index);
      return;
    }

    if (index === 6) {
      draft.compactMode = !draft.compactMode;
      renderItems(index);
      return;
    }

    if (index === 7) {
      saveAndClose();
    }
  });

  colorBox.on("select", (_item: unknown, index: number) => {
    if (index < THEME_COLOR_FIELDS.length) {
      const { key } = THEME_COLOR_FIELDS[index]!;
      const theme = currentTheme();
      const currentIndex = COLOR_PALETTE.indexOf(
        theme[key] as (typeof COLOR_PALETTE)[number]
      );
      const nextColor =
        COLOR_PALETTE[(currentIndex + 1) % COLOR_PALETTE.length]!;

      draft.themeOverrides[draft.theme] = {
        ...draft.themeOverrides[draft.theme],
        [key]: nextColor,
      };

      renderColorItems(index);
      return;
    }

    if (index === THEME_COLOR_FIELDS.length) {
      delete draft.themeOverrides[draft.theme];
      renderColorItems(index);
      return;
    }

    closeColorEditor();
  });

  renderItems(0);
  box.focus();
}
