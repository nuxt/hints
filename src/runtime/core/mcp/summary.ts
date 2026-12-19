import type { DevToolsNodeContext } from '@vitejs/devtools-kit'
import type { Immutable } from '@vitejs/devtools-kit/utils/shared-state'
import { RPC_NAMESPACE } from '../rpc-types'
import { UNTRUSTED_DATA_NOTE } from './types'
import type { HydrationMismatchPayload } from '../../hydration/types'
import type { ComponentLazyLoadData } from '../../lazy-load/schema'
import type { HtmlValidateReport } from '../../html-validate/types'

export const SUMMARY_ID = `${RPC_NAMESPACE}:summary`

export type HintsSnapshot = Immutable<{
  hydration: HydrationMismatchPayload[]
  lazyLoad: ComponentLazyLoadData[]
  htmlValidate: HtmlValidateReport[]
}>

const MAX_MESSAGES_PER_REPORT = 10
const ERROR_SEVERITY = 2
const MAX_VALUE_LENGTH = 300

/**
 * One Markdown page with every open hint, short enough for an agent's context:
 * ids, files and rule violations, without the HTML bodies.
 */
export function formatHintsSummary(snapshot: HintsSnapshot): string {
  const lines: string[] = ['# Nuxt Hints: open hints', '', `> ${UNTRUSTED_DATA_NOTE} Each such value is shown as inline code.`, '']

  lines.push(`## Hydration mismatches (${snapshot.hydration.length})`, '')
  if (snapshot.hydration.length === 0) {
    lines.push('None recorded.', '')
  }
  else {
    for (const mismatch of snapshot.hydration) {
      lines.push(`- ${code(mismatch.componentName ?? 'Unknown component')} in ${code(mismatch.fileLocation)} (id: ${idCode(mismatch.id)})`)
    }
    lines.push('', `Call the \`get-hydration-mismatches\` tool for the server and client HTML of each mismatch.`, '')
  }

  const lazyRoutes = snapshot.lazyLoad
    .map(hint => ({ hint, unused: hint.state.directImports.filter(entry => !entry.rendered) }))
    .filter(({ unused }) => unused.length > 0)
  const lazyCount = lazyRoutes.reduce((sum, { unused }) => sum + unused.length, 0)
  lines.push(`## Lazy-load suggestions (${lazyCount})`, '')
  if (lazyCount === 0) {
    lines.push('None recorded.', '')
  }
  else {
    for (const { hint, unused } of lazyRoutes) {
      lines.push(`- Route ${code(hint.route)} (id: ${idCode(hint.id)})`)
      for (const entry of unused) {
        lines.push(`  - ${code(entry.componentName)} from ${code(entry.importSource)}, imported by ${code(entry.importedBy)}, not rendered`)
      }
    }
    lines.push('', 'Use the Lazy prefix or defineAsyncComponent for these imports.', '')
  }

  const reports = snapshot.htmlValidate
    .map(report => ({ report, messages: reportMessages(report) }))
    .filter(({ messages }) => messages.length > 0)
  lines.push(`## HTML validation (${reports.length} ${reports.length === 1 ? 'page' : 'pages'} with issues)`, '')
  if (reports.length === 0) {
    lines.push('None recorded.', '')
  }
  else {
    for (const { report, messages } of reports) {
      const errors = messages.filter(message => message.severity === ERROR_SEVERITY).length
      lines.push(`- Route ${code(report.path)} (id: ${idCode(report.id)}): ${errors} errors, ${messages.length - errors} warnings`)
      for (const message of messages.slice(0, MAX_MESSAGES_PER_REPORT)) {
        lines.push(`  - ${Number(message.line)}:${Number(message.column)} ${code(message.ruleId)}: ${code(message.message)}`)
      }
      if (messages.length > MAX_MESSAGES_PER_REPORT) {
        lines.push(`  - and ${messages.length - MAX_MESSAGES_PER_REPORT} more`)
      }
    }
    lines.push('', `Call the \`get-html-validate-reports\` tool for the HTML each line and column points into.`, '')
  }

  return lines.join('\n')
}

/**
 * Agent surface beyond the RPC functions: a Markdown summary of all open hints,
 * as an MCP resource and as a tool for clients that only call tools.
 */
export function registerHintsAgentSurface(agent: DevToolsNodeContext['agent'], snapshot: () => HintsSnapshot) {
  const read = () => formatHintsSummary(snapshot())
  agent.registerResource({
    id: SUMMARY_ID,
    name: 'Nuxt Hints summary',
    description: 'Markdown overview of every open hint: hydration mismatches, lazy-load suggestions and HTML validation issues, with ids for the detail and dismiss tools.',
    mimeType: 'text/markdown',
    read: () => ({ text: read(), mimeType: 'text/markdown' }),
  })
  agent.registerTool({
    id: SUMMARY_ID,
    title: 'Summarize Nuxt Hints',
    description: 'Start here. Return a Markdown overview of every open Nuxt Hints finding in the running app (hydration mismatches, lazy-load suggestions, HTML validation issues) with the ids the other nuxt-hints tools take. Hints are recorded as pages are loaded in the browser, so load the page first if the list is empty.',
    safety: 'read',
    tags: ['nuxt-hints'],
    handler: () => read(),
  })
}

// one line, no backticks, capped: app text cannot break out of its inline code span
function code(value: unknown): string {
  const text = String(value ?? '').replace(/[\s`]+/g, ' ').trim()
  return `\`${text.length > MAX_VALUE_LENGTH ? `${text.slice(0, MAX_VALUE_LENGTH)}…` : text}\``
}

function reportMessages(report: HintsSnapshot['htmlValidate'][number]) {
  // a malformed stored report must not hide every other hint
  if (!Array.isArray(report.results)) return []
  return report.results.flatMap(result => Array.isArray(result?.messages) ? result.messages : [])
}

// ids are passed back to the dismiss tools, so they stay exact: a longer backtick fence holds any backtick, and JSON keeps line breaks on one line
function idCode(value: unknown): string {
  const raw = String(value ?? '')
  const text = /[\r\n]/.test(raw) ? JSON.stringify(raw) : raw
  const longestRun = Math.max(0, ...(text.match(/`+/g) ?? []).map(run => run.length))
  const fence = '`'.repeat(longestRun + 1)
  const pad = text.startsWith('`') || text.endsWith('`') ? ' ' : ''
  return `${fence}${pad}${text}${pad}${fence}`
}
