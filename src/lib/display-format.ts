const numbers = new Intl.NumberFormat();
const percentages = new Intl.NumberFormat(undefined, {
  style: "percent",
  maximumFractionDigits: 1,
});
const days = new Intl.NumberFormat(undefined, {
  style: "unit",
  unit: "day",
  unitDisplay: "narrow",
});
const relativeTime = new Intl.RelativeTimeFormat(undefined, {
  numeric: "auto",
  style: "short",
});

export const formatNumber = (value: number) => numbers.format(value);
export const formatPercent = (value: number) => percentages.format(value / 100);
export const formatDays = (value: number) => days.format(value);

export function formatActivityTime(value: string, now = Date.now()): string {
  const timestamp = new Date(value).getTime();
  if (Number.isNaN(timestamp)) return "";

  const seconds = Math.trunc((timestamp - now) / 1000);
  if (Math.abs(seconds) < 60) return relativeTime.format(0, "second");
  if (Math.abs(seconds) < 3600) return relativeTime.format(Math.trunc(seconds / 60), "minute");
  if (Math.abs(seconds) < 86400) return relativeTime.format(Math.trunc(seconds / 3600), "hour");
  if (Math.abs(seconds) < 604800) return relativeTime.format(Math.trunc(seconds / 86400), "day");
  return new Date(timestamp).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}
