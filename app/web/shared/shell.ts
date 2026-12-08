// What the shell owns and the pages only read: the words of the status labels and the help lists. They come from
// the shell at mount so that a change of wording in one place changes it on every screen.
export type Labelled = Record<string, [string, string]>;

export interface ShellLabels {
  labels: { reports: Labelled; work: Labelled; priority: Labelled; cadence: Record<string, string>; role: Record<string, string> };
  rubric: string[];
  helpStatus: Labelled;
  helpKinds: Record<string, string>;
  /** The kinds of NDP proposal. */
  type: Record<string, string>;
  /** What the "lessons from work" panel says on each page that has one. */
  workCopy: Record<string, { title: string; context: string; actions: Array<[string, string]> }>;
}

let current: ShellLabels | null = null;
export const useShellLabels = (next: ShellLabels): void => { current = next; };
export const shellLabels = (): ShellLabels => {
  if (!current) throw new Error('The shell has not given the page its labels');
  return current;
};
