/**
 * One of the shop's policies (/privacy, /returns, /delivery, /terms): the
 * shop's own text from RegEx (Website Manager → Terms), or for the terms and
 * conditions once the owner has written them, laid out as a document. The text
 * is plain; src/shared/policyText.mjs reads its headings, lists and date, and
 * a policy with three headings or more opens with "On this page". A policy
 * the shop has not written is not a page: NotFound is drawn instead.
 */
import { useShop } from "../app/shop.jsx";
import PageHead from "../components/PageHead.jsx";
import { policyContents, readPolicy } from "../shared/policyText.mjs";
import { buildCookiePolicyLink, POLICY_PAGES } from "../shared/routes.mjs";
import NotFound from "./NotFound.jsx";

function Lines({ lines }) {
  return lines.map((line, index) => (
    <span key={`${index}-${line}`}>
      {index ? <br /> : null}
      {line}
    </span>
  ));
}

export default function Policy({ route }) {
  const shop = useShop();
  const key = route?.policy || "";
  const text = String(shop.facts?.policies?.[key] || "").trim();
  if (!text) return <NotFound />;
  const label = POLICY_PAGES[key]?.label || "Policy";
  const policy = readPolicy(text);
  const contents = policyContents(policy);

  return (
    <div className="policy-page">
      <PageHead eyebrow="The small print" title={label} titleId="policy-title">
        From {shop.branches.map((branch) => branch.name).join(" and ") || shop.brand.name}.
        {policy.updated ? " " : null}
        {policy.updated ? <span className="policy-updated">{policy.updated}.</span> : null}
      </PageHead>
      <section className="page-body" aria-labelledby="policy-title">
        <div className="wrap">
          <div className="panel prose prose-page policy-doc">
            {contents.length ? (
              <nav className="policy-contents" aria-label="On this page">
                <h2>On this page</h2>
                <ol>
                  {contents.map((heading) => (
                    <li key={heading.id}>
                      <a href={`#${heading.id}`}>{heading.text}</a>
                    </li>
                  ))}
                </ol>
              </nav>
            ) : null}
            {policy.blocks.map((block, index) => {
              if (block.type === "heading") {
                return (
                  <h2 key={block.id} id={block.id}>
                    {block.text}
                  </h2>
                );
              }
              if (block.type === "list") {
                return (
                  <ul key={`list-${index}`}>
                    {block.items.map((item, at) => (
                      <li key={`${at}-${item}`}>{item}</li>
                    ))}
                  </ul>
                );
              }
              return (
                <p key={`p-${index}`}>
                  <Lines lines={block.lines} />
                </p>
              );
            })}
            {key === "privacy" ? (
              <p className="policy-more">
                What this site keeps in your browser, and your choice about it, is on the{" "}
                <a href={buildCookiePolicyLink()}>Cookies page</a>.
              </p>
            ) : null}
          </div>
        </div>
      </section>
    </div>
  );
}
