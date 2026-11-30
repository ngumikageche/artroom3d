/**
 * A pharmacy's logo, as an image at its file's own proportions.
 *
 * Receives the brand (src/shared/brands.mjs) and whether it sits on a dark
 * ground (`onDark`); `alt` replaces the brand's name where the page needs more
 * words. Its height on the page is set by the surrounding CSS: at most 60px in
 * a header and 44px on a phone, since the files are cut from a screenshot.
 */
export default function Logo({ brand, onDark = false, alt, className = "" }) {
  const file = onDark ? brand.logo.onDark : brand.logo.onLight;
  return (
    <img
      className={className ? `logo-img ${className}` : "logo-img"}
      src={file.src}
      width={file.width}
      height={file.height}
      alt={alt ?? brand.name}
      decoding="async"
    />
  );
}
