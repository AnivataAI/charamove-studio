// Signing in to LivLiv.

import type { LivLivAccount } from './livlivAccount'
import { copy } from './copy'
import { livlivError, LivLivHolder } from './LivLivAccountField'
import { PlayerMark } from './PlayerMark'
import { SignInSheet } from './SignInSheet'

export function LivLivAccountSheet({ account, onClose }: { account: LivLivAccount, onClose: () => void }) {
  return (
    <SignInSheet
      account={account}
      className="livliv-account-step"
      words={{ title: copy.livlivAccountConnect, how: copy.livlivAccountCodeHow }}
      picture={() => <div className="livliv-account-mark"><PlayerMark of="livliv" /></div>}
      holder={LivLivHolder}
      error={livlivError}
      onClose={onClose}
    />
  )
}
