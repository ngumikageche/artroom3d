/**
 * Links to the other pages of a long list: Previous, the page numbers (the
 * first, the last and those around this one, with gaps marked), and Next, as
 * v2's round pills. Receives { page, pages, hrefFor(number) }; nothing is
 * drawn for one page.
 */
import Icon from "./Icon.jsx";

/** The page numbers to show, with null where a run is left out: [1, null, 4, 5, 6, null, 12]. */
function pageList(page, pages) {
  const wanted = new Set(
    [1, pages, page - 1, page, page + 1].filter((number) => number >= 1 && number <= pages),
  );
  const list = [];
  for (const number of [...wanted].sort((a, b) => a - b)) {
    const previous = list[list.length - 1];
    if (previous && number - previous > 1) list.push(null);
    list.push(number);
  }
  return list;
}

export default function Pagination({ page = 1, pages = 1, hrefFor }) {
  if (!(pages > 1)) return null;
  return (
    <nav className="pagination" aria-label="Pages">
      {page > 1 ? (
        <a className="pg-step" href={hrefFor(page - 1)} rel="prev">
          <Icon name="chevron-left" />
          Previous
        </a>
      ) : null}
      <ol>
        {pageList(page, pages).map((number, index) =>
          number === null ? (
            <li key={`gap-${index}`} className="pg-gap" aria-hidden="true">
              …
            </li>
          ) : (
            <li key={number}>
              <a href={hrefFor(number)} aria-current={number === page ? "page" : undefined}>
                <span className="sr-only">Page </span>
                {number}
              </a>
            </li>
          ),
        )}
      </ol>
      {page < pages ? (
        <a className="pg-step" href={hrefFor(page + 1)} rel="next">
          Next
          <Icon name="chevron-right" />
        </a>
      ) : null}
    </nav>
  );
}
