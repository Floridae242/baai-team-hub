// The help centre: its articles and lessons are copy owned by the shell (ui/guide/topics-*.js, lessons.js) and given to the page.
export interface GuideTopic {
  id: string; page: string; title: string; when: string; steps: string[]; after: string; missing: string; buttons: string;
  also?: string; who?: 'manager' | 'admin' | 'lead'; pages?: string[];
}
export interface GuideLesson {
  id: string; title: string; about: string; prepare: string; result: string; stuck: string; topics?: string[];
  steps: Array<{ title: string; text: string }>;
}
export interface TourPref { welcomed: boolean; lesson: string | null; step: number; done: string[] }
