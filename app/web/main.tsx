// Entry of the React bundle. The shell imports it, puts an element on the page and asks for a page in it.
import { Component, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { CalendarPage, type CalendarPageProps } from './calendar/CalendarPage';
import { PortfolioPage, type PortfolioPageProps } from './portfolio/PortfolioPage';
import { isDirty, writeDraft } from './portfolio/draft';
import { LeaderboardPage, type LeaderboardPageProps } from './leaderboard/LeaderboardPage';
import { MembersPage, type MembersPageProps } from './members/MembersPage';
import { ProfilePage, type ProfilePageProps } from './profile/ProfilePage';
import { NoticesPage, type NoticesPageProps } from './notifications/NoticesPage';
import { SkillsPage, type SkillsPageProps } from './skills/SkillsPage';
import { LearningPage, type LearningPageProps } from './learning/LearningPage';
import { MonthlySharing, MyLearning, SharingTable, TeamLearning, Timeline } from './learning/LearningSections';
import type { LearningData, MonthlyData, SharingData, TimelineData } from '../shared/types/learning';
import { ReportPage, type ReportPageProps } from './report/ReportPage';
import { SettingsContent, type SettingsProps } from './settings/SettingsContent';
import { GuidePage, type GuidePageProps } from './guide/GuidePage';
import { AdminViews, type AdminProps } from './admin/AdminViews';
import { OverviewPage, type OverviewProps } from './overview/OverviewPage';
import { KnowledgePage, type KnowledgePageProps } from './knowledge/KnowledgePage';
import { CommunityPage, type CommunityPageProps } from './community/CommunityPage';
import { HelpPage, type HelpPageProps } from './help/HelpPage';
import { FinderResults, type FinderProps } from './help/FinderResults';
import { TrashPage, type TrashPageProps } from './trash/TrashPage';
import { AarPage, type AarPageProps } from './aar/AarPage';
import { CtcPage, type CtcPageProps } from './ctc/CtcPage';
import { NdpPage, type NdpPageProps } from './ndp/NdpPage';
import { useShellLabels, type ShellLabels } from './shared/shell';
import { useTransport, type Transport } from './shared/api';

// For the test that holds this model to the old one.
export { buildEvents } from './calendar/events';

// A page that cannot be drawn is handed back to the shell, which shows the old one.
class Fallback extends Component<{ onError: (error: unknown) => void; children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  override componentDidCatch(error: unknown) { this.props.onError(error); }
  override render() { return this.state.failed ? null : this.props.children; }
}

/** Draws before returning, so the shell can then move focus and restore the scroll place. Returns the way to remove it. */
export function mountCalendar(element: Element, props: CalendarPageProps, onError: (error: unknown) => void): () => void {
  const root = createRoot(element, { onCaughtError: () => {} });
  flushSync(() => root.render(<Fallback onError={onError}><CalendarPage {...props} /></Fallback>));
  return () => root.unmount();
}

export interface MountPortfolioProps extends PortfolioPageProps { request: Transport }

/** The portfolio, drawn before returning like the calendar. */
export function mountPortfolio(element: Element, { request, ...props }: MountPortfolioProps, onError: (error: unknown) => void): () => void {
  useTransport(request);
  const root = createRoot(element, { onCaughtError: () => {} });
  flushSync(() => root.render(<Fallback onError={onError}><PortfolioPage {...props} /></Fallback>));
  return () => root.unmount();
}

/** The shell asks before leaving the editor or closing the tab. */
export const portfolioUnsaved = (): boolean => isDirty();
/** The shell drops an unsaved layout when the person leaves the editor. */
export const dropPortfolioDraft = (): void => writeDraft(null);

/** The leaderboard, drawn before returning. */
export function mountLeaderboard(element: Element, props: LeaderboardPageProps, onError: (error: unknown) => void): () => void {
  const root = createRoot(element, { onCaughtError: () => {} });
  flushSync(() => root.render(<Fallback onError={onError}><LeaderboardPage {...props} /></Fallback>));
  return () => root.unmount();
}

/** The member directory, drawn before returning. */
export function mountMembers(element: Element, props: MembersPageProps, onError: (error: unknown) => void): () => void {
  const root = createRoot(element, { onCaughtError: () => {} });
  flushSync(() => root.render(<Fallback onError={onError}><MembersPage {...props} /></Fallback>));
  return () => root.unmount();
}

/** A member's profile; saving goes through the shell's own request. */
export function mountProfile(element: Element, { request, ...props }: ProfilePageProps & { request: Transport }, onError: (error: unknown) => void): () => void {
  useTransport(request);
  const root = createRoot(element, { onCaughtError: () => {} });
  flushSync(() => root.render(<Fallback onError={onError}><ProfilePage {...props} /></Fallback>));
  return () => root.unmount();
}

/** The list of notices, drawn before returning. */
export function mountNotices(element: Element, props: NoticesPageProps, onError: (error: unknown) => void): () => void {
  const root = createRoot(element, { onCaughtError: () => {} });
  flushSync(() => root.render(<Fallback onError={onError}><NoticesPage {...props} /></Fallback>));
  return () => root.unmount();
}

/** The words the shell owns (status labels, help lists); every page that uses the shared parts needs them first. */
export const setShellLabels = (labels: ShellLabels): void => useShellLabels(labels);

/** The skills page, drawn from the team state before returning. */
export function mountSkills(element: Element, props: SkillsPageProps, onError: (error: unknown) => void): () => void {
  const root = createRoot(element, { onCaughtError: () => {} });
  flushSync(() => root.render(<Fallback onError={onError}><SkillsPage {...props} /></Fallback>));
  return () => root.unmount();
}

/** The NDP proposals page, drawn from the team state before returning. */
export function mountNdp(element: Element, props: NdpPageProps, onError: (error: unknown) => void): () => void {
  const root = createRoot(element, { onCaughtError: () => {} });
  flushSync(() => root.render(<Fallback onError={onError}><NdpPage {...props} /></Fallback>));
  return () => root.unmount();
}

/** The CTC page, drawn from the team state before returning. */
export function mountCtc(element: Element, props: CtcPageProps, onError: (error: unknown) => void): () => void {
  const root = createRoot(element, { onCaughtError: () => {} });
  flushSync(() => root.render(<Fallback onError={onError}><CtcPage {...props} /></Fallback>));
  return () => root.unmount();
}

/** Shared AAR: my rounds, or one round's board. */
export function mountAar(element: Element, props: AarPageProps, onError: (error: unknown) => void): () => void {
  const root = createRoot(element, { onCaughtError: () => {} });
  flushSync(() => root.render(<Fallback onError={onError}><AarPage {...props} /></Fallback>));
  return () => root.unmount();
}

/** The trash list, drawn before returning. */
export function mountTrash(element: Element, props: TrashPageProps, onError: (error: unknown) => void): () => void {
  const root = createRoot(element, { onCaughtError: () => {} });
  flushSync(() => root.render(<Fallback onError={onError}><TrashPage {...props} /></Fallback>));
  return () => root.unmount();
}

/** "หาคนช่วย": the tabs and my requests, drawn before returning. */
export function mountHelp(element: Element, props: HelpPageProps, onError: (error: unknown) => void): () => void {
  const root = createRoot(element, { onCaughtError: () => {} });
  flushSync(() => root.render(<Fallback onError={onError}><HelpPage {...props} /></Fallback>));
  return () => root.unmount();
}

/** The people found for a search, drawn into the place the shell left for them. */
export function mountFinder(element: Element, props: FinderProps, onError: (error: unknown) => void): () => void {
  const root = createRoot(element, { onCaughtError: () => {} });
  flushSync(() => root.render(<Fallback onError={onError}><FinderResults {...props} /></Fallback>));
  return () => root.unmount();
}

/** The community list or one topic, drawn into the place the shell left for it. */
export function mountCommunity(element: Element, props: CommunityPageProps, onError: (error: unknown) => void): () => void {
  const root = createRoot(element, { onCaughtError: () => {} });
  flushSync(() => root.render(<Fallback onError={onError}><CommunityPage {...props} /></Fallback>));
  return () => root.unmount();
}

/** The knowledge list or one post, drawn into the place the shell left for it. */
export function mountKnowledge(element: Element, props: KnowledgePageProps, onError: (error: unknown) => void): () => void {
  const root = createRoot(element, { onCaughtError: () => {} });
  flushSync(() => root.render(<Fallback onError={onError}><KnowledgePage {...props} /></Fallback>));
  return () => root.unmount();
}

/** The overview, drawn from the team state before returning. */
export function mountOverview(element: Element, props: OverviewProps, onError: (error: unknown) => void): () => void {
  const root = createRoot(element, { onCaughtError: () => {} });
  flushSync(() => root.render(<Fallback onError={onError}><OverviewPage {...props} /></Fallback>));
  return () => root.unmount();
}

/** Draws a node into an element before returning, handing a failure back to the shell. */
function mountNode(element: Element, node: ReactNode, onError: (error: unknown) => void): () => void {
  const root = createRoot(element, { onCaughtError: () => {} });
  flushSync(() => root.render(<Fallback onError={onError}>{node}</Fallback>));
  return () => root.unmount();
}

export const mountLearning = (element: Element, props: LearningPageProps, onError: (error: unknown) => void) =>
  mountNode(element, <LearningPage {...props} />, onError);

/** My records go into the element; the team's records go into the place the shell left below the sharing table. */
export function mountLearningRecords(element: Element, props: { data: LearningData; userId: string; team: Element | null }, onError: (error: unknown) => void): () => void {
  const mine = mountNode(element, <MyLearning data={props.data} />, onError);
  const team = props.team ? mountNode(props.team, <TeamLearning data={props.data} userId={props.userId} />, onError) : () => {};
  return () => { mine(); team(); };
}

export const mountSharing = (element: Element, props: { data: SharingData }, onError: (error: unknown) => void) =>
  mountNode(element, <SharingTable data={props.data} />, onError);
export const mountMonthly = (element: Element, props: { data: MonthlyData }, onError: (error: unknown) => void) =>
  mountNode(element, <MonthlySharing data={props.data} />, onError);
export const mountTimeline = (element: Element, props: { data: TimelineData; query: string; role: string; members: Array<{ id: string; display_name: string }> },
  onError: (error: unknown) => void) => mountNode(element, <Timeline {...props} />, onError);

export const mountReport = (element: Element, props: ReportPageProps, onError: (error: unknown) => void) =>
  mountNode(element, <ReportPage {...props} />, onError);

export const mountSettings = (element: Element, props: SettingsProps, onError: (error: unknown) => void) =>
  mountNode(element, <SettingsContent {...props} />, onError);

export const mountGuide = (element: Element, props: GuidePageProps, onError: (error: unknown) => void) =>
  mountNode(element, <GuidePage {...props} />, onError);

export const mountAdmin = (element: Element, props: AdminProps, onError: (error: unknown) => void) =>
  mountNode(element, <AdminViews {...props} />, onError);
