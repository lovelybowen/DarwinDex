import css from './loading-tracks.module.css'

const paw = 'M4 1h3v4H4zM9 1h3v4H9zM0 5h3v4H0zM13 5h3v4h-3zM6 7h4v2h2v2h2v3h-4v-1H6v1H2v-3h2V9h2z'
const hoof = 'M5 1h2v11H6v1H2v-2H1V7h1V5h1V3h2zM9 1h2v2h2v2h1v2h1v4h-1v2h-4v-1H9z'
const bird = 'M7 0h2v8h1V6h2V4h2V2h2v4h-2v2h-2v2h-2v2H9v4H7v-4H6v-2H4V8H2V6H0V2h2v2h2v2h2v2h1z'

export function LoadingTracks({ label }: { label: string }) {
  return (
    <div className={css.trail} role="status" aria-label={label}>
      {[paw, paw, hoof, hoof, bird, bird].map((path, index) => (
        <svg
          key={index}
          viewBox="0 0 16 16"
          aria-hidden="true"
          style={{ animationDelay: `${index * 180}ms` }}
        >
          <path d={path} fill="currentColor" />
        </svg>
      ))}
    </div>
  )
}
