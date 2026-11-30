import { POSTS } from './posts'

function Strip({ colors, big }) {
  return (
    <span className={big ? 'strip big' : 'strip'} aria-hidden="true">
      {colors.map((c, i) => (
        <i key={i} style={{ background: c }} />
      ))}
    </span>
  )
}

function Card({ post }) {
  return (
    <a className="post-card" href={`#/journal/${post.slug}`}>
      <Strip colors={post.palette} />
      <h3>{post.title}</h3>
      <p>{post.summary}</p>
      <small>{post.minutes} min read</small>
    </a>
  )
}

export function JournalList() {
  return (
    <section className="page journal" aria-label="Colour Journal">
      <a className="link" href="#/" autoFocus>
        ← Back to the studio
      </a>
      <p className="eyebrow">Kizazi</p>
      <h2>Colour Journal</h2>
      <p className="lead">Know-how on colour from the studio: how to mix it, choose it and see it. Short reads, with swatches.</p>
      <div className="posts">
        {POSTS.map((p) => (
          <Card key={p.slug} post={p} />
        ))}
      </div>
    </section>
  )
}

export function JournalPost({ slug }) {
  const i = POSTS.findIndex((p) => p.slug === slug)
  if (i < 0) return <JournalList />
  const post = POSTS[i]
  const next = [POSTS[(i + 1) % POSTS.length], POSTS[(i + 2) % POSTS.length]]
  return (
    <article className="page journal" aria-label={post.title}>
      <a className="link" href="#/journal" autoFocus>
        ← Colour Journal
      </a>
      <Strip colors={post.palette} big />
      <h2>{post.title}</h2>
      <p className="muted">{post.minutes} min read</p>
      <div className="post-body">
        {post.body.map((b, k) =>
          Array.isArray(b) ? (
            <div className="swatches" key={k}>
              {b.map(([hex, label], j) => (
                <figure key={j}>
                  <span style={{ background: hex }} />
                  <figcaption>{label}</figcaption>
                </figure>
              ))}
            </div>
          ) : b.startsWith('## ') ? (
            <h3 key={k}>{b.slice(3)}</h3>
          ) : (
            <p key={k}>{b}</p>
          ),
        )}
      </div>
      <h3 className="more">Read next</h3>
      <div className="posts">
        {next.map((p) => (
          <Card key={p.slug} post={p} />
        ))}
      </div>
      <p>
        <a className="link" href="#/">
          ← Back to the studio
        </a>
      </p>
    </article>
  )
}
