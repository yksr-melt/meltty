const SPARK_CHARS = ["▁", "▂", "▃", "▄", "▅", "▆", "▇", "█"];

export function sparkline(
  values: number[],
  width: number,
  max: number
): string {
  if (width <= 0) {
    return "";
  }

  const trimmed = values.slice(-width);
  const padCount = Math.max(0, width - trimmed.length);
  const padded = [...new Array(padCount).fill(0), ...trimmed];

  return padded
    .map((value) => {
      const ratio =
        max > 0 ? Math.min(1, Math.max(0, value / max)) : 0;
      const index = Math.min(
        SPARK_CHARS.length - 1,
        Math.floor(ratio * SPARK_CHARS.length)
      );

      return SPARK_CHARS[index];
    })
    .join("");
}
