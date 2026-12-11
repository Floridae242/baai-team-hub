// The portfolio: a reader's view, or the editor when the address says `edit` and the portfolio is the person's own.
import { link } from '../shared/format';
import { ButtonLink, TextLink } from '../shared/ui';
import type { PortfolioData } from '../../shared/types/portfolio';
import { Studio } from './Studio';
import { openDraft, savedLayout } from './draft';
import { ShellButton, Showcase, type PortfolioShell } from './Showcase';

export interface PortfolioPageProps {
  data: PortfolioData;
  query: string;
  shell: PortfolioShell;
  leave: (message?: string) => void;
  reload: () => void;
}

export const isEditing = (data: PortfolioData, query: string): boolean => data.can_edit && Boolean(new URLSearchParams(query).get('edit'));

export function PortfolioPage({ data, query, shell, leave, reload }: PortfolioPageProps) {
  if (isEditing(data, query)) {
    openDraft(data);
    return <Studio data={data} shell={shell} leave={leave} reload={reload} />;
  }
  const saved = savedLayout(data);
  return <>
    <div className="pf-tools">{data.can_edit ? <ButtonLink href={link('learning', { edit: '1' })} kind="primary" icon="edit">แต่งพอร์ต</ButtonLink> : <>
      <TextLink href={link('learning')}>กลับพอร์ตของฉัน</TextLink>
      <ShellButton name="portfolio-consult" title="ขอคำปรึกษา" id={data.owner.id} kind="primary" /></>}
      <TextLink href={link('members')}>รายชื่อสมาชิก</TextLink></div>
    <div className="pf-frame"><Showcase data={data} layout={saved} shell={shell} /></div>
  </>;
}
