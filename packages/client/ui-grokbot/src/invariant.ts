/**
 * Package-owned invariant companion for `@deepseek-ai/dsh-client-ui-grokbot`.
 * @module @deepseek-ai/dsh-client-ui-grokbot/invariant
 */

/* jscpd:ignore-start */
import type { Context } from '@deepseek-ai/cordis'
import type { InvariantInstaller } from '@deepseek-ai/dsh-invariants'

const PACKAGE_NAME = '@deepseek-ai/dsh-client-ui-grokbot'

/** Cordis companion plugin name. */
export const name = 'client-ui-grokbot-invariant'
/** Service required before the companion can reserve package ownership. */
export const inject = ['invariants']

/**
 * No runtime invariant: this package is a browser projection over Host HTTP
 * routes and settings namespaces. It emits no cordis events and owns no
 * cross-plugin mutable state; slot registrations prove disposal through the
 * HMR-safety spec.
 */
const install: InvariantInstaller = () => {}

/**
 * Register this package's invariant companion.
 * @param ctx - Cordis context carrying the invariant service.
 * @returns the installed registration's disposer after setup succeeds.
 */
export const apply = (ctx: Context): Promise<() => void> =>
  Promise.resolve(ctx.invariants.register(PACKAGE_NAME, install))
/* jscpd:ignore-end */
