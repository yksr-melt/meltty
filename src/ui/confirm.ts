import blessed from "neo-blessed";

import { getTheme } from "./theme";

export function showConfirm(
  screen: any,
  themeName: string,
  message: string,
  onResult: (confirmed: boolean) => void
): void {
  const theme = getTheme(themeName);

  const box = blessed.box({
    parent: screen,
    top: "center",
    left: "center",
    width: "100%-4",
    height: 5,
    label: " Confirm ",
    border: {
      type: "line",
    },
    content: ` ${message}\n\n Press y to confirm, any other key to cancel`,
    style: {
      fg: theme.fg,
      bg: theme.bg,
      border: {
        fg: theme.warning,
      },
      label: {
        fg: theme.warning,
      },
    },
  });

  let settled = false;
  let active = false;

  function cleanup(confirmed: boolean) {
    if (settled) {
      return;
    }

    settled = true;
    active = false;
    screen.removeListener("keypress", onKeypress);
    box.destroy();
    onResult(confirmed);
  }

  function onKeypress(_ch: string, key: { name?: string; full?: string }) {
    if (!active || settled) {
      return;
    }

    if (key.name === "y") {
      cleanup(true);
      return;
    }

    if (key.name === "return" || key.name === "enter") {
      return;
    }

    cleanup(false);
  }

  screen.on("keypress", onKeypress);
  screen.render();

  setImmediate(() => {
    if (settled) {
      return;
    }

    active = true;
    screen.render();
  });
}
