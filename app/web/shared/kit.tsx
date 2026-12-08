// The small parts the old screens build from strings (ui/core/common.js), as React components with the same markup.
import type { HelpRequest } from '../../shared/types/state';
import type { ReactNode } from 'react';
import { dateLabel, link } from './format';
import { shellLabels } from './shell';
import { Icon, Mascot } from './ui';

const statusIcons: Record<string, string> = {
  submitted: 'status-success', pending: 'status-pending', overdue: 'status-warning', waived: 'document',
  ontrack: 'status-success', risk: 'status-warning', blocked: 'status-blocked',
};
const actionIcons: Record<string, string[]> = {
  proposal: ['add', 'edit'], demand: ['add', 'edit'], site: ['add', 'edit'], member: ['add', 'edit'],
  topic: ['add'], reply: ['discussion'], period: ['add', 'edit'], update: ['edit'], assessment: ['self-assessment'], learning: ['add', 'edit'], assign: ['team'], 'comment-edit': ['edit'],
  'knowledge-write': ['add'], 'work-knowledge-write': ['add'], 'knowledge-edit': ['edit'],
  retry: ['refresh'], render: ['refresh'],
};

const timeFormat = new Intl.DateTimeFormat('th-TH', { timeZone: 'Asia/Bangkok', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
export const timeLabel = (value: string | null | undefined): string => value ? timeFormat.format(new Date(value)) : '';
export const range = (item: { starts_on: string | null; ends_on: string | null }): string => `${dateLabel(item.starts_on)} – ${dateLabel(item.ends_on)}`;

export const validDay = (value: string | null): string => value && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) &&
  new Date(value).toISOString().startsWith(value) ? value : '';

export const Pill = ({ label, color = '', symbol = '' }: { label: string; color?: string; symbol?: string }) =>
  <span className={`pill ${color}`}>{symbol && <Icon name={symbol} />}{label}</span>;

export const Badge = ({ group, value }: { group: 'reports' | 'work' | 'priority'; value: string }) => {
  const entry = shellLabels().labels[group][value];
  return entry ? <Pill label={entry[0]} color={entry[1]} symbol={statusIcons[value]} /> : null;
};

/** A button the shell answers through `data-action`; the icon follows the action and whether it edits. */
export const Action = ({ name, title, id = '', kind = 'secondary' }: { name: string; title: string; id?: string; kind?: string }) => {
  const [primary, edit] = actionIcons[name] ?? [];
  const symbol = id && edit ? edit : primary;
  return <button type="button" className={`btn ${kind}`} data-action={name} data-id={id}>{symbol && <Icon name={symbol} />}{title}</button>;
};

export const TextLink = ({ href, children, keepSearch = false }: { href: string; children: ReactNode; keepSearch?: boolean }) =>
  <a className="textbtn" href={href} {...(keepSearch ? { 'data-keep-search': '' } : {})}>{children}</a>;

export const ExternalLink = ({ href, children }: { href: string; children: ReactNode }) =>
  <a className="textbtn" target="_blank" rel="noopener noreferrer" href={href}>{children}</a>;

export const Heading = ({ title, description, right, art, scene }: { title: string; description: string; right?: ReactNode; art?: string; scene?: string }) =>
  <header className={`heading${art ? ' illustrated-heading' : ''}${scene ? ' scene-heading scene-' + scene : ''}`}>
    <div className="heading-copy"><h1 tabIndex={-1}>{title}</h1><p className="sub">{description}</p></div>
    {art && <span className="heading-art"><Mascot name={art} eager /></span>}
    {right && <div className="heading-action">{right}</div>}
  </header>;

export const Panel = ({ title, children, right, symbol }: { title: string; children: ReactNode; right?: ReactNode; symbol?: string }) =>
  <section className="panel"><header className="panelhead"><h2>{symbol && <Icon name={symbol} />}{title}</h2>{right}</header>{children}</section>;

export const Empty = ({ message, illustrated = false }: { message: string; illustrated?: boolean }) =>
  <div className="empty">{illustrated ? <Mascot name="empty" /> : <Icon name="document" />}<p>{message}</p></div>;

export const Description = ({ title, text }: { title: string; text: string | null | undefined }) =>
  text ? <div><dt>{title}</dt><dd>{text}</dd></div> : null;

export const PageTabs = ({ page, query, tabs, label }: { page: string; query: URLSearchParams; tabs: Array<[string, string]>; label: string }) => {
  const active = query.get('tab') || '';
  return <nav className="filter-links page-tabs" aria-label={label}>{tabs.map(([key, title]) =>
    <a key={key} href={link(page, key ? { tab: key } : {})} aria-current={key === active ? 'true' : undefined}>{title}</a>)}</nav>;
};

export const FilterLinks = ({ page, query, entries, label }: { page: string; query: URLSearchParams; entries: Array<[string, string]>; label: string }) => {
  const active = query.get('view') || '';
  return <nav className="filter-links" aria-label={label}><Icon name="filter" />{entries.map(([value, title]) => {
    const next = new URLSearchParams(query);
    next.delete('id');
    if (value) next.set('view', value);
    else next.delete('view');
    return <a key={value} href={link(page, next)} data-keep-search="" aria-current={active === value ? 'true' : undefined}>{title}</a>;
  })}</nav>;
};

/** The search the shell drives (`applySearch`): it reads `data-search-input` and the rows' `data-search-text`. */
export const SearchBox = ({ label, placeholder, value }: { label: string; placeholder: string; value: string | null }) =>
  <div className="search-control"><label htmlFor="find-record">{label}</label>
    <div className="search-input"><Icon name="search" /><input id="find-record" type="search" data-search-input autoComplete="off"
      placeholder={placeholder} maxLength={120} defaultValue={value ?? ''} aria-controls="search-results" />
      <button type="button" data-action="clear-search" aria-label="ล้างคำค้น" hidden><Icon name="close" /></button></div></div>;

export const SearchableRows = <Item,>({ items, row, noItems }: { items: Item[]; row: (item: Item) => ReactNode; noItems: string }) =>
  <div id="search-results">
    <p className="result-count" data-result-count role="status">{items.length} รายการ</p>
    {items.length ? items.map(row) : <Empty message={noItems} illustrated />}
    {items.length > 0 && <div data-no-match hidden><Empty message="ไม่พบรายการที่ตรงกับคำค้น" illustrated />
      <div className="empty-action"><Action name="clear-search" title="ล้างคำค้น" /></div></div>}
  </div>;

export const LoadingBlock = ({ label }: { label: string }) =>
  <div className="loading-block" role="status"><span>{label}</span><i aria-hidden="true" /><i aria-hidden="true" /><i aria-hidden="true" /></div>;

// Places the shell fills in after the page is drawn. React draws only what they hold at first and never draws them again.
export const TopicSlot = ({ kind, id }: { kind: string; id: string }) =>
  <div id="topic-space" data-topic={`${kind}:${id}`}><LoadingBlock label="กำลังโหลดพื้นที่ทำงานของทีม…" /></div>;
export const EvidenceSlot = ({ kind, id }: { kind: string; id: string }) => <div data-evidence={`${kind}:${id}`} />;
export const TrashSlot = ({ type, id, children }: { type: string; id: string; children: ReactNode }) =>
  <div data-trash-state={`${type}:${id}`}>{children}</div>;
export const TrashButton = ({ type, id, label = 'ลบ' }: { type: string; id: string; label?: string }) =>
  <button type="button" className="btn secondary" data-action="trash" data-id={`${type}:${id}`}>{label}</button>;

/** The choices of a select; the select itself carries `defaultValue`. */
export const Options = ({ values, placeholder }: { values: Array<[string, string]>; placeholder?: string }) => <>
  {placeholder && <option value="">{placeholder}</option>}
  {values.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
</>;

export const siteOptions = (sites: Array<{ id: string; site_code: string; name: string }>): Array<[string, string]> =>
  sites.map((site) => [site.id, `${site.site_code} · ${site.name}`]);

export const validMonth = (value: string | null): string => value && /^\d{4}-(0[1-9]|1[0-2])$/.test(value) ? value : '';

/** The shell's list of requests that concern me and come from this record. */
export const Illustration = ({ name }: { name: string }) =>
  <img className="baai-mascot" src={`/assets/baai/pixel/illustrations/bee-${name}.webp`} width="192" height="192" alt="" decoding="async" />;

export const isManager = (role: string): boolean => role === 'admin' || role === 'lead';

/** The panel of lessons shared from this kind of work; the shell fills `#work-knowledge-posts` once the page is drawn. */
export function WorkKnowledge({ source, site }: { source: string; site?: { id: string; site_code: string; name: string } | null }) {
  const copy = shellLabels().workCopy[source];
  if (!copy) return null;
  const query = new URLSearchParams({ source });
  if (site) query.set('q', site.site_code);
  return <section className="panel work-knowledge" aria-labelledby="work-knowledge-title">
    <header className="panelhead"><h2 id="work-knowledge-title"><Icon name="document" />{copy.title}</h2>
      <TextLink href={link('knowledge', query)}>{site ? 'ค้นบทเรียนด้วยรหัสไซต์' : 'ดูทั้งหมดในคลังความรู้'}</TextLink></header>
    <div className="section-body">
      {site && <p className="work-knowledge-site">{`ไซต์ ${site.site_code} · ${site.name}`}</p>}
      <p className="sub">{copy.context}</p>
      <div className="row-actions">{copy.actions.map(([type, title], index) => {
        const context = new URLSearchParams({ source, type });
        if (site) context.set('site', site.id);
        return <Action key={type} name="work-knowledge-write" title={title} id={context.toString()} kind={index === 0 ? 'primary' : 'secondary'} />;
      })}</div>
      <div id="work-knowledge-posts" data-query={query.toString()}>
        <KnowledgeLoading message="กำลังโหลดเรื่องที่แชร์ล่าสุด…" />
      </div>
    </div>
  </section>;
}

/** The requests of mine that start from this record (state.requests holds only this person's own). */
export const SourceRequests = ({ requests, userId, kind, id }: { requests: ReadonlyArray<HelpRequest>; userId: string; kind: string; id: string }) => {
  const items = requests.filter((item) => item.source?.kind === kind && item.source.id === id);
  if (!items.length) return null;
  const { helpKinds, helpStatus } = shellLabels();
  return <section className="source-requests" aria-label="คำขอของงานนี้"><h4>คำขอของงานนี้ที่เกี่ยวกับฉัน</h4><ul>{items.map((item) => {
    const received = item.recipient_id === userId;
    const [statusLabel, statusColor] = helpStatus[item.status] ?? [item.status, ''];
    return <li key={item.id}><TextLink href={link('help', { tab: received ? 'inbox' : 'sent' })}>{item.title}</TextLink>
      {' '}<span className="sub">{helpKinds[item.kind]} · {received ? 'จาก ' + item.requester_name : 'ถึง ' + item.recipient_name}</span>
      {' '}<Pill label={statusLabel} color={statusColor} /></li>;
  })}</ul></section>;
};

/** The "⋯" menu on a post: its author and the managers get it. */
export const PostMenu = ({ type, id, title, authorId, user }: { type: string; id: string; title: string; authorId: string; user: { id: string; role: string } }) =>
  isManager(user.role) || authorId === user.id ?
    <details className="more-menu"><summary aria-label={`ตัวเลือกเพิ่มเติมของ ${title}`}>⋯</summary>
      <div className="more-items"><TrashButton type={type} id={id} label="ลบโพสต์" /></div></details> : null;

export const KnowledgeLoading = ({ message }: { message: string }) => <div className="knowledge-loading" role="status"><p className="sub">{message}</p>
  <div className="knowledge-skeleton" aria-hidden="true"><div><span /><span /><span /></div><div><span /><span /><span /></div></div></div>;
