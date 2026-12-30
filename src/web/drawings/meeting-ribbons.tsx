/** One ribbon from each answer to the place where they meet. */
export function MeetingRibbons({ count }: { count: number }) {
  const middle = (count - 1) / 2;
  return (
    <svg className="ribbons" viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true">
      {Array.from({ length: count }, (_, side) => {
        const start = ((side + 0.5) * 100) / count;
        const end = 50 + (side - middle) * 1.8;
        return (
          <path
            key={side}
            className={`ribbon side-${side + 1}`}
            d={`M${start} 0C${start} 26 ${end} 12 ${end} 40`}
            vectorEffect="non-scaling-stroke"
          />
        );
      })}
    </svg>
  );
}
