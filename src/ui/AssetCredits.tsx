import { useEffect, useRef } from 'react'
import { ASSET_CREDITS } from './creditList'

const link = 'font-medium text-sky-700 underline underline-offset-2'

/** 寫實街景的素材來源：作品、作者、授權與改動 */
export function AssetCredits({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => dialog.current?.showModal(), [])
  return (
    <dialog
      ref={dialog}
      data-testid="asset-credits"
      aria-labelledby="credits-heading"
      onClose={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) e.currentTarget.close()
      }}
      className="max-h-[85vh] w-[min(36rem,calc(100vw-2rem))] rounded-2xl bg-white p-0 text-stone-800 shadow-2xl backdrop:bg-black/50"
    >
      <div className="space-y-5 p-5 sm:p-7">
        <header className="flex items-center justify-between gap-4">
          <h2 id="credits-heading" className="text-2xl font-black">
            素材來源
          </h2>
          <button type="button" data-testid="credits-close" onClick={() => dialog.current?.close()} className="min-h-11 rounded-lg bg-stone-200 px-4 font-bold active:bg-stone-300">
            關閉
          </button>
        </header>
        {ASSET_CREDITS.map((group) => (
          <section key={group.source} className="space-y-2">
            <h3 className="font-bold">
              {group.source}・
              <a href={group.licenseUrl} target="_blank" rel="noreferrer" className={link}>
                {group.license}
              </a>
            </h3>
            <p className="text-sm text-stone-600">{group.changes}</p>
            <ul className="divide-y divide-stone-200 text-sm">
              {group.items.map((item) => (
                <li key={item.title} className="flex items-baseline justify-between gap-3 py-2">
                  <span className="min-w-0">
                    <a href={item.url} target="_blank" rel="noreferrer" className={link}>
                      {item.title}
                    </a>
                    <span className="text-stone-600">　{item.author}</span>
                  </span>
                  <span className="shrink-0 text-stone-600">{item.use}</span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </dialog>
  )
}
