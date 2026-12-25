import symbol from '../assets/ybm-symbol.png'
import { t } from './text'

/** The yeshiva's symbol with the app's name. The name of the yeshiva is written out, so the image needs no alt text. */
export function Brand({ large = false }: { large?: boolean }) {
  return (
    <div className={large ? 'brand large' : 'brand'}>
      <img src={symbol} alt="" width="274" height="115" />
      <div>
        <h1>{t.appName}</h1>
        <p>{t.yeshiva}{large && `, ${t.town}`}</p>
      </div>
    </div>
  )
}
