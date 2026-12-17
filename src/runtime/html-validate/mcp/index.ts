import * as v from 'valibot'
import { toStandardJsonSchema } from '@valibot/to-json-schema'
import { SERVER_RPC_NAMES } from '../../core/rpc-types'
import { clearHtmlValidateReport, getHtmlValidateReports } from '../api-handlers'
import { UNTRUSTED_DATA_NOTE } from '../../core/mcp/types'
import type { HintsRpcFunction } from '../../core/mcp/types'

const tags = ['nuxt-hints', 'html-validate', 'accessibility']

export const getHtmlValidateReportsTool = {
  name: SERVER_RPC_NAMES.getHtmlValidateReports,
  type: 'query',
  handler: getHtmlValidateReports,
  agent: {
    title: 'List HTML validation reports',
    description: `List the html-validate reports for the pages the dev server rendered with errors (streamed renders are skipped, and a page without a report is not proven valid): the route (path), the formatted HTML, and the html-validate results with each rule violation (ruleId, message, line and column in that HTML). Use it to find invalid or inaccessible markup, then fix the component that renders it. ${UNTRUSTED_DATA_NOTE}`,
    safety: 'read',
    tags,
  },
} satisfies HintsRpcFunction

export const clearHtmlValidateReportTool = {
  name: SERVER_RPC_NAMES.clearHtmlValidateReport,
  type: 'action',
  args: [toStandardJsonSchema(v.pipe(v.string(), v.description('Id of the HTML validation report to dismiss.')))],
  handler: clearHtmlValidateReport,
  agent: {
    title: 'Dismiss an HTML validation report',
    description: 'Remove one HTML validation report from the Hints panel by id, once handled. The page is validated again the next time it is rendered.',
    safety: 'destructive',
    tags,
    examples: [{ args: ['<report id>'] }],
  },
} satisfies HintsRpcFunction
