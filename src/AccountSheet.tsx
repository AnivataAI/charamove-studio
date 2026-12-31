// Signing in to Anivata.

import type { Account } from './account'
import type { JobAccess } from './generation/types'
import { accountError } from './AccountField'
import { AnivataMark, Holder, Residents } from './Anivata'
import { copy } from './copy'
import { SignInSheet } from './SignInSheet'

export function AccountSheet({ account, access, onClose, onAuthorized }: { account: Account, access?: JobAccess, onAuthorized?: () => void, onClose: () => void }) {
  return (
    <SignInSheet
      account={account}
      className="account-step"
      words={{ title: copy.accountEnter, how: copy.accountCodeHow }}
      picture={mood => (
        <div className="account-art">
          <AnivataMark width={152} />
          <Residents key={mood === 'glad' ? 'glad' : 'here'} mood={mood} />
        </div>
      )}
      holder={({ name, avatar_png, points }) => <Holder name={name} avatar={avatar_png} points={points} unnamed={copy.account} unit={copy.accountPoints} />}
      error={accountError}
      ready={access ? (known, problem) => !problem && known.job_access === access : undefined}
      onAgain={access ? () => { void account.signIn(access) } : undefined}
      onAuthorized={onAuthorized}
      onClose={onClose}
    />
  )
}
