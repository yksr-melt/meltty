export type Command =
  | {
      type: "empty";
      args: string[];
    }
  | {
      type: "help";
      args: string[];
    }
  | {
      type: "quit";
      args: string[];
    }
  | {
      type: "settings";
      args: string[];
    }
  | {
      type: "refresh";
      args: string[];
    }
  | {
      type: "kill";
      args: string[];
    }
  | {
      type: "terminalmove";
      args: string[];
    }
  | {
      type: "unknown";
      name: string;
      args: string[];
    };

export function parseCommand(
  input: string
): Command {
  const trimmed = input.trim().replace(/^:/, "").trim();

  if (!trimmed) {
    return {
      type: "empty",
      args: [],
    };
  }

  const parts = trimmed.split(/\s+/);

  const name = parts[0]?.toLowerCase() ?? "";
  const args = parts.slice(1);

  switch (name) {
    case "help":
    case "h":
      return {
        type: "help",
        args,
      };

    case "q":
    case "quit":
      return {
        type: "quit",
        args,
      };

    case "s":
    case "settings":
      return {
        type: "settings",
        args,
      };

    case "r":
    case "refresh":
    case "reload":
      return {
        type: "refresh",
        args,
      };

    case "k":
    case "kill":
      return {
        type: "kill",
        args,
      };

    case "tm":
    case "terminalmove":
      return {
        type: "terminalmove",
        args,
      };

    default:
      return {
        type: "unknown",
        name,
        args,
      };
  }
}
