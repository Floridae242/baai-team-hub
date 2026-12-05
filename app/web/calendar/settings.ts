// What the address asks the calendar to show. Everything worth reopening is kept in the address.
import { link, today } from '../shared/format';
import type { Role, TeamMember } from '../../shared/types/state';

export const modes = ['month', 'agenda'] as const;
export const scopes = ['mine', 'members', 'team'] as const;
export type Mode = (typeof modes)[number];
export type Scope = (typeof scopes)[number];

export interface CalendarSettings {
  month: string;
  mode: Mode;
  scope: Scope;
  /** The opened day, or ''. */
  day: string;
  kind: string;
  who: string[];
  site: string;
}

// Address parameters are typed by anyone, so only real months and days are used.
const validMonth = (value: string | null): string => value && /^\d{4}-(0[1-9]|1[0-2])$/.test(value) ? value : '';
const validDay = (value: string | null): string => value && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) &&
  new Date(value).toISOString().startsWith(value) ? value : '';
const oneOf = <Value extends string>(options: readonly Value[], value: string | null): Value | undefined =>
  options.find((option) => option === value);

export interface SettingsContext { members: TeamMember[]; role: Role; narrow: boolean; now?: Date }

export function readSettings(params: URLSearchParams, { members, role, narrow, now }: SettingsContext): CalendarSettings {
  const asked = params.get('owner') ? 'members' : params.get('scope');
  return {
    month: validMonth(params.get('month')) || today(now).slice(0, 7),
    mode: oneOf(modes, params.get('mode')) ?? (narrow ? 'agenda' : 'month'),
    scope: oneOf(scopes, asked) ?? (role === 'member' ? 'mine' : 'team'),
    day: validDay(params.get('day')),
    kind: params.get('kind') || '',
    who: (params.get('who') || params.get('owner') || '').split(',').filter((id) => members.some((member) => member.id === id)),
    site: params.get('site') || '',
  };
}

export type Changes = Record<string, string>;

/** The address of this calendar with some settings changed; '' removes one. The opened day closes unless asked for. */
export function calendarHref(params: URLSearchParams, { month, mode, scope }: CalendarSettings, changes: Changes): string {
  const next = new URLSearchParams(params);
  for (const [key, value] of Object.entries({ month, mode, scope, day: '', ...changes })) {
    if (value) next.set(key, value);
    else next.delete(key);
  }
  return link('calendar', next);
}
