/** Mandatory disclosures shown on every Rentomojo listing (browse + detail).
 * Rents are indicative only; Brikflo may earn a commission via the link. */
export function RentomojoDisclosure({ className = '' }: { className?: string }) {
  return (
    <p className={`text-xs leading-relaxed text-faint ${className}`}>
      Prices indicative — final price confirmed on Rentomojo. Rented via Rentomojo — Brikflo may earn a
      commission if you rent through our link.
    </p>
  );
}
