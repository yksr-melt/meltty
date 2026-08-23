export interface Theme {
  bg: string;
  fg: string;
  header: string;
  selectedFg: string;
  selectedBg: string;
  border: string;
  muted: string;
  warning: string;
  error: string;
  success: string;
}

const themes: Record<string, Theme> = {
  Default: {
    bg: "black",
    fg: "white",
    header: "cyan",
    selectedFg: "black",
    selectedBg: "white",
    border: "gray",
    muted: "gray",
    warning: "yellow",
    error: "red",
    success: "green",
  },

  Dark: {
    bg: "black",
    fg: "white",
    header: "white",
    selectedFg: "black",
    selectedBg: "white",
    border: "white",
    muted: "gray",
    warning: "yellow",
    error: "red",
    success: "green",
  },

  Light: {
    bg: "white",
    fg: "black",
    header: "blue",
    selectedFg: "white",
    selectedBg: "blue",
    border: "black",
    muted: "gray",
    warning: "yellow",
    error: "red",
    success: "green",
  },

  "High Contrast": {
    bg: "black",
    fg: "white",
    header: "yellow",
    selectedFg: "black",
    selectedBg: "yellow",
    border: "white",
    muted: "white",
    warning: "yellow",
    error: "red",
    success: "green",
  },
};

export function getTheme(name: string): Theme {
  return themes[name] ?? themes.Default;
}

export function getThemeNames(): string[] {
  return Object.keys(themes);
}
