export function safeNextPath(value: string | null | undefined): string {
  if (!value || !value.startsWith("/") || value.startsWith("//") || /[\\\u0000-\u001f]/.test(value)) return "/home";
  const url = new URL(value, "https://skuterran.invalid");
  return url.origin === "https://skuterran.invalid" ? url.pathname + url.search + url.hash : "/home";
}
