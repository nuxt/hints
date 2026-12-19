export const HINTS_ROUTE = '/__nuxt_hints'

/** Header carrying the per-process token that the dev server requires on html-validate reports. */
export const REPORT_TOKEN_HEADER = 'x-nuxt-hints-token'

export type HintsRequestHandler = (request: Request, path: string) => Response | Promise<Response>

export function jsonResponse(data: unknown, init: ResponseInit = {}): Response {
  return new Response(JSON.stringify(data), {
    ...init,
    headers: { 'content-type': 'application/json; charset=utf-8', ...init.headers },
  })
}

export function errorResponse(status: number, message: string): Response {
  return jsonResponse({ error: message, status }, { status })
}

export async function readJsonBody<T = unknown>(request: Request): Promise<T | undefined> {
  try {
    return await request.json() as T
  }
  catch {
    return undefined
  }
}
