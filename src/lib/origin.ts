// The public origin of this deployment. Never taken from the request's Host header,
// so a forged header can't point server-side calls (which carry store tokens) elsewhere.
export function publicOrigin(): string {
  if (process.env.PUBLIC_ORIGIN) return process.env.PUBLIC_ORIGIN.replace(/\/$/, "");
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  return `http://localhost:${process.env.PORT ?? 4671}`;
}
