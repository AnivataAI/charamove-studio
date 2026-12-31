// The user's LivLiv account (src-tauri/src/livliv_account.rs): signing in through its page in the browser, and the
// email and the name it has.

import type { LivLivAccountKnown, StudioHost } from './host.ts'
import { SignIn } from './signIn.ts'

export type LivLivAccountHost = Pick<StudioHost, 'livlivAccount' | 'livlivAccountBegin' | 'livlivAccountAsk' | 'livlivAccountStop' | 'livlivAccountLook' | 'livlivAccountLeave' | 'livlivAccountOpen'>

export class LivLivAccount extends SignIn<LivLivAccountKnown> {
  constructor(host: LivLivAccountHost, rest?: (seconds: number) => Promise<void>) {
    super({
      name: 'livliv-account',
      known: () => host.livlivAccount(),
      begin: () => host.livlivAccountBegin(),
      ask: () => host.livlivAccountAsk(),
      stop: () => host.livlivAccountStop(),
      look: () => host.livlivAccountLook(),
      leave: () => host.livlivAccountLeave(),
      open: () => host.livlivAccountOpen(),
      isUnread: ({ email, name }) => email === '' && name === '',
    }, rest)
  }
}
