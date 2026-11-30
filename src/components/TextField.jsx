/**
 * One labelled box of a form, in design v2's look: the label, the box (one
 * line, or several with `multiline`), an optional fixed `prefix` inside it
 * (such as "+254"), a hint and the error, each tied to the box for a screen
 * reader. Receives { id, label, optional?, hint?, error?, prefix?, multiline? }
 * and passes everything else to the input itself.
 */
export default function TextField({
  id,
  label,
  optional = false,
  hint = "",
  error = "",
  prefix = "",
  multiline = false,
  className = "",
  ...input
}) {
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(" ") || undefined;
  const control = multiline ? (
    <textarea id={id} aria-invalid={error ? true : undefined} aria-describedby={describedBy} {...input} />
  ) : (
    <input id={id} aria-invalid={error ? true : undefined} aria-describedby={describedBy} {...input} />
  );
  const classes = ["text-field", error ? "has-error" : "", className].filter(Boolean).join(" ");

  return (
    <div className={classes}>
      <label htmlFor={id}>
        {label}
        {optional ? <span className="tf-optional"> (optional)</span> : null}
      </label>
      {prefix ? (
        <div className="tf-prefixed">
          <span className="tf-prefix" aria-hidden="true">
            {prefix}
          </span>
          {control}
        </div>
      ) : (
        control
      )}
      {hint ? (
        <p className="tf-hint" id={hintId}>
          {hint}
        </p>
      ) : null}
      {error ? (
        <p className="tf-error" id={errorId}>
          {error}
        </p>
      ) : null}
    </div>
  );
}
