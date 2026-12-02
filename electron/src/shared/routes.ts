export const INTERNAL_ROUTES = [
  'shell',
  'newtab',
  'history',
  'downloads',
  'bookmarks',
  'passwords',
  'extensions',
  'settings',
  'sync',
  'ai',
] as const

export type InternalRoute = (typeof INTERNAL_ROUTES)[number]

export const INTERNAL_URL = (route: InternalRoute): string => `browser://${route}`

export function isInternalRoute(value: string): value is InternalRoute {
  return (INTERNAL_ROUTES as readonly string[]).includes(value)
}
