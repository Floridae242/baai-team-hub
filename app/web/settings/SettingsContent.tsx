// Team settings: members and roles, sites and who looks after them, reporting periods. The heading and the form dialogs
// belong to the shell (`data-action` buttons open them).
import { Action, Badge, Empty, Panel, Pill, range, timeLabel } from '../shared/kit';
import { shellLabels } from '../shared/shell';
import type { CtcPeriod, CtcSite } from '../../shared/types/ctc';
import type { SettingsConfig } from '../../shared/types/overview';

export interface SettingsProps { config: SettingsConfig; sites: CtcSite[]; periods: CtcPeriod[]; isAdmin: boolean; teamOpen: boolean }

export function SettingsContent({ config, sites, periods, isAdmin, teamOpen }: SettingsProps) {
  const { labels } = shellLabels();
  const withPeriods = new Set(periods.map((period) => period.site_id));
  const siteRows = sites.map((site) => <article key={site.id} className="compact-item">
    <div className="itemtop"><h3>{`${site.site_code} · ${site.name}`}</h3><Pill label={site.active ? 'ใช้งาน' : 'ปิดใช้งาน'} color={site.active ? 'green' : ''} /></div>
    <p>{`${site.customer_name} · ${labels.cadence[site.cadence]}`}</p>
    <div className="row-actions"><Action name="site" title="แก้ไขไซต์" id={site.id} /><Action name="assign" title="จัดการผู้รับผิดชอบ" id={site.id} />
      {Boolean(site.active) && site.cadence !== 'custom' && withPeriods.has(site.id) && <Action name="next-period" title="สร้างรอบถัดไป" id={site.id} />}</div></article>);
  const memberRows = config.members.map((member) => <article key={member.id} className="compact-item">
    <div className="itemtop"><h3>{member.display_name}</h3><div className="badges">{!teamOpen && member.can_propose ? <Pill label="ส่งข้อเสนอ NDP ได้" color="blue" /> : null}
      <Pill label={member.active ? 'ใช้งาน' : 'ปิดใช้งาน'} color={member.active ? 'green' : ''} /></div></div>
    <p>{`${labels.role[member.role]} · ${member.identity_subject ?? ''}`}</p><Action name="member" title="แก้ไขสมาชิก" id={member.id} /></article>);
  const periodRows = periods.map((item) => <article key={item.id} className="compact-item">
    <div className="itemtop"><h3>{`${item.site_name} · ${range(item)}`}</h3><Badge group="reports" value={item.report_status} /></div>
    <p>{`กำหนดส่ง ${timeLabel(item.due_at)}`}</p><Action name="period" title="แก้ไขรอบ" id={item.id} /></article>);
  return <div className="grid"><div>
    {isAdmin && <Panel title="สมาชิกและสิทธิ์" symbol="permissions" right={<Action name="member" title="เพิ่มสมาชิก" />}>{memberRows.length ? memberRows : <Empty message="ยังไม่มีสมาชิก" />}</Panel>}
    <Panel title="ไซต์และผู้รับผิดชอบ" symbol="site" right={<Action name="site" title="เพิ่มไซต์" />}>{siteRows.length ? siteRows : <Empty message="ยังไม่มีไซต์" />}</Panel>
  </div><div><Panel title="รอบรายงาน" symbol="reporting-period" right={sites.some((site) => site.active) ? <Action name="period" title="เพิ่มรอบรายงาน" /> : undefined}>
    {periodRows.length ? periodRows : <Empty message="ยังไม่มีรอบรายงาน" />}</Panel></div></div>;
}
