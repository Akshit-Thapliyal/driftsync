import type { ReactNode } from 'react';

const buildings: ReactNode[] = [
  <>
    <path d="M4 22 26 6 48 22Z" fill="#e8562a" />
    <path d="M8 22H44V48H8Z" fill="#173f4f" />
    <path d="M14 28h9v8h-9zM29 28h9v8h-9z" fill="#ffe1a8" />
    <path d="M21 38H31V48H21Z" fill="#fff" />
  </>,
  <>
    <path d="M6 20 16 12V20L26 12V20L36 12V20H46V48H6Z" fill="#3f8a73" />
    <path d="M12 28h8v8h-8zM24 28h8v8h-8zM36 28h6v8h-6z" fill="#ffe1a8" />
  </>,
  <>
    <path d="M14 4H38V48H14Z" fill="#173f4f" />
    <path
      d="M19 10h5v6h-5zM28 10h5v6h-5zM19 21h5v6h-5zM28 21h5v6h-5zM19 32h5v6h-5zM28 32h5v6h-5z"
      fill="#ffe1a8"
    />
  </>,
  <>
    <path d="M6 20Q26-4 46 20Z" fill="#b93f1a" />
    <path d="M6 20H46V48H6Z" fill="#8b5a44" />
    <path d="M12 48V32Q19 24 26 32V48ZM30 27h10v9h-10z" fill="#ffe1a8" />
  </>,
];

/**
 * Only helps the eye find an inspection again. It is picked from the record's ID,
 * so every device draws the same one, and it says nothing about the real building.
 */
export function BuildingIcon({ recordId = '' }: { recordId?: string }) {
  const total = [...recordId].reduce((sum, letter) => sum + letter.charCodeAt(0), 0);
  return (
    <svg className="building-icon" viewBox="0 0 52 52" aria-hidden="true">
      {buildings[total % buildings.length]}
    </svg>
  );
}
