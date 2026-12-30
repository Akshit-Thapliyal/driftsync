import type { ReactNode } from 'react';
import type { Answer } from '../../core/operation';

const door = <path d="M118 32H202V152H118Z" fill="#3f8a73" />;

/** Drawn only for the starter form's fire exit question. Choice IDs never change meaning. */
const fireExit: Record<string, { wall: string; floor: string; scene: ReactNode }> = {
  clear: {
    wall: '#d5ecdf',
    floor: '#a9d3bd',
    scene: (
      <>
        <path d="M118 32H202V152H118Z" fill="#fffaf0" />
        <path d="M202 32 238 50V168L202 152Z" fill="#3f8a73" />
      </>
    ),
  },
  blocked: {
    wall: '#ffd0b8',
    floor: '#eaa98a',
    scene: (
      <>
        {door}
        <path d="M92 94H162V156H92Z" fill="#c98a50" />
        <path d="M168 118H234V156H168Z" fill="#dba067" />
        <path d="M162 94 180 84V146L162 156ZM234 118 250 109V147L234 156Z" fill="#a06a38" />
        <path d="M122 94H134V156H122ZM196 118H206V156H196Z" fill="#f0cda0" />
      </>
    ),
  },
  damaged: {
    wall: '#ffe9c4',
    floor: '#e6c58c',
    scene: (
      <>
        {door}
        <path
          d="M146 32 158 58 142 76 164 100 150 122M158 58 178 66M164 100 184 96"
          fill="none"
          stroke="#0d2d3a"
          strokeWidth="4"
        />
        <path d="M184 152 202 126V152Z" fill="#0d2d3a" />
      </>
    ),
  },
};

export function hasPicture(fieldId: string, value: Answer): boolean {
  return fieldId === 'fire-exit' && typeof value === 'string' && Object.hasOwn(fireExit, value);
}

export function ChoicePicture({ value }: { value: Answer }) {
  const picture = fireExit[String(value)];
  if (!picture) return null;
  return (
    <svg className="choice-picture" viewBox="0 0 320 170" aria-hidden="true">
      <path d="M0 0H320V170H0Z" fill={picture.wall} />
      <path d="M0 150H320V170H0Z" fill={picture.floor} />
      {picture.scene}
      <rect x="126" y="8" width="68" height="20" rx="3" fill="#2c6b58" />
      <text x="160" y="23" textAnchor="middle" fontSize="13" fontWeight="700" fill="#fff">
        EXIT
      </text>
    </svg>
  );
}
