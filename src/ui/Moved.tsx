import { Icon } from './Icon'
import { Brand } from './Brand'
import { t } from './text'

/** The tree's page in the yeshiva's student portal. Whoever is not signed in there gets the sign-in page, and from it the home page: hence the steps. */
export const PORTAL_TREE = 'https://bot-midrash.yehudae.net/portal/?act=chavruta_tree'

/** Above everything, also before signing in: the tree moved to the portal, and a link to it. The site under it is as it was, for viewing. */
export function MovedBanner({ onHow, onHide }: { onHow(): void; onHide(): void }) {
  return (
    <aside className="moved-banner" aria-label={t.moved.title}>
      <p><strong>{t.moved.title}.</strong> {t.moved.onlyView}</p>
      <a href={PORTAL_TREE}>{t.moved.goBot}</a>
      <button className="quiet" onClick={onHow}>{t.howToGet}</button>
      <button className="quiet hide" aria-label={t.moved.hide} title={t.moved.hide} onClick={onHide}><Icon name="close" /></button>
    </aside>
  )
}

/** From the banner: how to find the tree in the portal. */
export function Moved({ onStay }: { onStay(): void }) {
  const m = t.moved
  return (
    <main className="welcome moved">
      <Brand />
      <h2>{m.title}</h2>
      <p>{m.text}</p>
      <a className="go" href={PORTAL_TREE}>{m.go}</a>
      <h3>{m.how}</h3>
      <ol className="way">
        <li>
          <div className="phone" aria-hidden="true">
            <strong>{m.signIn}</strong>
            <span className="line">{m.phone}</span>
            <span className="press">{m.sendCode}</span>
          </div>
          <p><b>{m.step1}</b> {m.step1Text}</p>
        </li>
        <li>
          <div className="phone" aria-hidden="true">
            <span className="blank" /><span className="blank" /><span className="blank" />
            <span className="bar">
              {m.bar.map((word, i) => <span key={word} className={i === 1 ? 'press' : undefined}><i />{word}</span>)}
            </span>
          </div>
          <p><b>{m.step2}</b> {m.step2Text}</p>
        </li>
        <li>
          <div className="phone" aria-hidden="true">
            <strong>{m.info}</strong>
            <span className="line">{m.rooms}</span>
            <span className="line">{m.list}</span>
            <span className="line press">{t.appName}</span>
          </div>
          <p><b>{m.step3}</b> {m.step3Text}</p>
        </li>
      </ol>
      <p>{m.game}</p>
      <p className="muted">{m.noAccess}</p>
      <button className="quiet" onClick={onStay}>{m.stay}</button>
    </main>
  )
}
