// server-only template: `#shared/hints-config` also reaches the browser bundle
// @ts-expect-error virtual file
import { reportToken } from '#shared/hints-server-config'

/** Per-process token the server renderer sends with html-validate reports, so the dev server can reject reports from anyone else. */
export function getReportToken(): string {
  return reportToken as string
}
