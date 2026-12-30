import type { DeviceContents } from '../../core/device-store';
import { buildRecords, type FieldAnswer } from '../../core/records';
import { sampleRecord } from './saved-demo';

/** Everything the guide looks at. It watches what really happened, not which buttons were used. */
export type DemoSituation = {
  ashaOnline: boolean;
  raviOnline: boolean;
  asha: DeviceContents;
  ravi: DeviceContents;
  headOffice: DeviceContents;
};

export type GuideStep = {
  title: string;
  text: string;
  /** Which panel to look at next. */
  look: 'Asha' | 'Ravi' | 'Head office';
  /** Something that must be put right first, for example after switching the signal on early. */
  missing?: (now: DemoSituation) => string | null;
  done: (now: DemoSituation) => boolean;
  /** The visitor undid what this step needs, so the guide goes back one step. */
  undone?: (now: DemoSituation) => boolean;
};

export const guideSteps: GuideStep[] = [
  {
    title: 'Take both devices offline',
    text: 'Asha and Ravi walk into the basement. Turn off the signal on both devices.',
    look: 'Asha',
    done: ({ ashaOnline, raviOnline }) => !ashaOnline && !raviOnline,
  },
  {
    title: 'Let them disagree',
    text: 'On Asha’s device, change “Fire exit” to Clear. On Ravi’s, change it to Blocked. Both answers are safe on their devices.',
    look: 'Asha',
    missing: (now) => {
      if (now.ashaOnline || now.raviOnline) return 'First turn the signal off on both devices.';
      return bothWrote(now) && sameAnswer(now)
        ? 'Both devices give the same answer now. Change one of them.'
        : null;
    },
    done: (now) => bothWrote(now) && !sameAnswer(now),
  },
  {
    title: 'Bring the signal back',
    text: 'Turn the signal on again for both. Many apps would now keep the last answer and lose the other.',
    look: 'Ravi',
    done: ({ headOffice }) => fireExit(headOffice)?.status === 'conflict',
    undone: (now) => (bothWrote(now) && sameAnswer(now)) || syncedWithoutConflict(now),
  },
  {
    title: 'Choose the right answer',
    text: 'DriftSync kept both, because neither person had seen the other’s answer. Head office decides.',
    look: 'Head office',
    done: ({ headOffice }) => {
      const status = fireExit(headOffice)?.status;
      return status === 'answered' || status === 'empty';
    },
  },
  {
    title: 'Now a harder case',
    text: 'Take Asha offline again and change “Site contact” to Meera Shah.',
    look: 'Asha',
    // The form can also be changed in the full app. Then there is nothing left to do here.
    done: ({ asha, ashaOnline, headOffice }) =>
      !hasContactQuestion(headOffice) ||
      (!ashaOnline && isWaiting(asha, answerTo(asha, 'contact'))),
  },
  {
    title: 'Change the form behind her back',
    text: 'Head office wants two questions instead of one. Split “Site contact” into “First name” and “Last name”.',
    look: 'Head office',
    done: ({ headOffice }) => !hasContactQuestion(headOffice),
  },
  {
    title: 'Bring Asha back',
    text: 'Her answer was written for a question that no longer exists. Turn her signal on.',
    look: 'Asha',
    done: ({ asha }) => asha.waiting.size === 0 && !hasContactQuestion(asha),
  },
];

/** The step at which head office may split the question. Earlier, it would spoil the story. */
export const splitStep = 5;

/** Moves on past every step that is already done, or back when one was undone. */
export function nextStep(step: number, now: DemoSituation): number {
  let next = guideSteps[step]?.undone?.(now) ? step - 1 : step;
  while (guideSteps[next]?.done(now)) next += 1;
  return next;
}

export function answerTo(contents: DeviceContents, fieldId: string): FieldAnswer | undefined {
  return buildRecords(contents.operations, contents.forms)
    .find(({ recordId }) => recordId === sampleRecord)
    ?.answers.find(({ field }) => field.id === fieldId);
}

function fireExit(contents: DeviceContents) {
  return answerTo(contents, 'fire-exit');
}

function bothWrote({ asha, ravi }: DemoSituation): boolean {
  return isWaiting(asha, fireExit(asha)) && isWaiting(ravi, fireExit(ravi));
}

function sameAnswer({ asha, ravi }: DemoSituation): boolean {
  return fireExit(asha)?.value === fireExit(ravi)?.value;
}

/** Everyone has every edit, and nobody disagrees. While edits still travel, the counts differ. */
function syncedWithoutConflict({ asha, ravi, headOffice }: DemoSituation): boolean {
  const devices = [asha, ravi, headOffice];
  const nothingWaiting = devices.every(({ waiting }) => waiting.size === 0);
  const sameEdits = devices.every(({ operations }) => operations.length === asha.operations.length);
  return nothingWaiting && sameEdits && fireExit(headOffice)?.status !== 'conflict';
}

function isWaiting({ waiting }: DeviceContents, answer: FieldAnswer | undefined): boolean {
  return answer?.current.some(({ opId }) => waiting.has(opId)) ?? false;
}

export function hasContactQuestion({ forms }: DeviceContents): boolean {
  return forms.at(-1)?.fields.some(({ id }) => id === 'contact') ?? false;
}
