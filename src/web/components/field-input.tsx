import { useId } from 'react';
import type { Field } from '../../core/form';
import { maxTextLength, type Answer } from '../../core/operation';

type Props = {
  field: Field;
  /** What the person typed, before it becomes an answer. */
  text: string;
  problem?: string;
  onChange: (text: string) => void;
};

export function FieldInput({ field, text, problem, onChange }: Props) {
  const id = useId();
  const problemId = `${id}-problem`;
  const label = (
    <>
      {field.label}
      {field.required && <span className="soft"> (needed)</span>}
    </>
  );

  if (field.type === 'choice') {
    return (
      <fieldset className="field">
        <legend>{label}</legend>
        <div className="options">
          {field.choices.map((choice) => (
            <label key={choice.id} className="option">
              <input
                type="radio"
                name={id}
                checked={text === choice.id}
                onChange={() => onChange(choice.id)}
              />
              <span>{choice.label}</span>
            </label>
          ))}
          {text !== '' && (
            <button className="link-button" type="button" onClick={() => onChange('')}>
              Clear answer
            </button>
          )}
        </div>
      </fieldset>
    );
  }

  const shared = {
    id,
    className: 'input',
    value: text,
    'aria-invalid': problem ? true : undefined,
    'aria-describedby': problem ? problemId : undefined,
  };

  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {field.type === 'text' ? (
        <textarea
          {...shared}
          rows={1}
          maxLength={maxTextLength}
          onChange={(event) => onChange(event.target.value)}
        />
      ) : (
        <input
          {...shared}
          type={field.type === 'date' ? 'date' : 'text'}
          inputMode={field.type === 'number' ? 'decimal' : undefined}
          maxLength={maxTextLength}
          autoComplete="off"
          onChange={(event) => onChange(event.target.value)}
        />
      )}
      {problem && (
        <p className="problem" id={problemId}>
          {problem}
        </p>
      )}
    </div>
  );
}

export function answerToText(value: Answer): string {
  return value === null ? '' : String(value);
}

/** Returns the answer, or a sentence explaining why the text cannot be one. */
export function textToAnswer(text: string, field: Field): { value: Answer } | { problem: string } {
  const trimmed = text.trim();
  if (trimmed === '') return { value: null };
  if (field.type !== 'number') return { value: trimmed };

  const value = Number(trimmed);
  return Number.isFinite(value) ? { value } : { problem: 'Enter a number, such as 4 or 2.5.' };
}
