import { Fragment } from 'react';
// The people found for a search in "หาคนช่วย": the form (the shell reads it on submit) and a card for each person.
// "ขอคำปรึกษา" and "มอบหมายงาน" are the shell's buttons and open its forms with the result the shell holds.
import { dateLabel, link, longDay } from '../shared/format';
import { shellLabels } from '../shared/shell';
import { Action, Empty, Pill, TextLink } from '../shared/kit';
import { ButtonLink } from '../shared/ui';
import { helpSourceUrl, readinessNames } from './HelpPage';
import type { FinderPerson, FinderResult } from '../../shared/types/help';

export interface FinderProps { result: FinderResult; query: string; role: string; portfolioOpen: string[] }

const readinessText = (person: FinderPerson): string => {
  const item = person.availability;
  if (!item) return 'ยังไม่ระบุความพร้อม';
  return `${readinessNames[item.status]}${item.until_on ? ' (ระบุถึง ' + longDay(item.until_on) + ')' : ''}${item.note ? ' · ' + item.note : ''}`;
};

const workUrl = (work: FinderPerson['works'][number], person: FinderPerson): string => work.kind === 'post' ? link('knowledge', { id: work.id }) :
  work.kind === 'community' ? link('community', { id: work.id }) : work.kind === 'ndp' ? link('ndp', { id: work.id }) : link('learning', { member: person.id });

function Field({ name, title, value, type = 'text', hint = '' }: { name: string; title: string; value: string; type?: string; hint?: string }) {
  return <div className="formgroup"><label htmlFor={`finder-${name}`}>{title}</label>
    <input id={`finder-${name}`} name={name} type={type} defaultValue={value} maxLength={300} placeholder={hint} /></div>;
}

function Form({ result, params }: { result: FinderResult; params: URLSearchParams }) {
  const value = (key: string, fallback = ''): string => params.has(key) ? params.get(key) ?? '' : fallback;
  return <form className="finder-form" data-finder role="search">
    <Field name="q" title="ปัญหาหรือคำค้น" value={value('q')} type="search" hint="เช่น อ่านใบแจ้งหนี้สแกนไม่ครบ" />
    <Field name="must" title="ทักษะที่จำเป็น (คั่นด้วยจุลภาค)" value={value('must', result.skills.must.join(', '))} hint="เช่น OCR, SAP" />
    <Field name="nice" title="ทักษะเสริม" value={value('nice')} hint="เช่น Power Automate" />
    <div className="formrow"><Field name="start" title="ต้องการช่วยตั้งแต่" value={value('start', result.start)} type="date" /><Field name="end" title="ถึง" value={value('end', result.end)} type="date" /></div>
    <input type="hidden" name="from" defaultValue={value('from')} />
    <button type="submit" className="btn primary">ค้นหาคน</button></form>;
}

function Person({ person, role, open }: { person: FinderPerson; role: string; open: boolean }) {
  const matched = [...person.matched_must, ...person.matched_nice];
  const reason = [matched.length ? 'ตรงทักษะ ' + matched.join(', ') : '', person.works[0] ? `${person.works[0].role}: ${person.works[0].title}` : ''].filter(Boolean).join(' · ');
  return <article className="person-card" data-person={person.id}>
    <header><h3>{person.display_name}</h3><p className="sub">{`${person.team_name} · ${shellLabels().labels.role[person.role]}`}</p></header>
    <p className="match-reason">{reason}</p>
    <p className="badges">{person.matched_must.map((name) => <Pill key={'m' + name} label={'ตรง ' + name} color="green" />)}
      {person.matched_nice.map((name) => <Pill key={'n' + name} label={'เสริม ' + name} color="blue" />)}
      {person.missing.map((name) => <Pill key={'x' + name} label={'ยังไม่พบ ' + name} color="orange" />)}</p>
    {person.works.length ? <ul className="person-works">{person.works.map((work, index) => <li key={index}><span className="sub">{`${work.label} · ${work.role}`}</span>
      <TextLink href={workUrl(work, person)}>{work.title}</TextLink>{work.detail && <p className="excerpt">{work.detail}</p>}</li>)}</ul> :
      <p className="sub">ยังไม่มีผลงานที่ตรงซึ่งคุณเปิดได้</p>}
    {person.claims.length > 0 && <p className="sub">{person.claims.map((claim, index) => <Fragment key={index}>{index > 0 && <br />}{`${claim.role}: ${claim.title}`}</Fragment>)}</p>}
    {person.assessments.length > 0 && <p className="sub">{'ประเมินตนเอง (ไม่ใช่การรับรอง): ' + person.assessments.map((item) =>
      `${item.title} ระดับ ${item.level} เมื่อ ${dateLabel(item.date)}`).join(' · ')}</p>}
    <p>{'ความพร้อม: ' + readinessText(person)}</p>
    <div className="row-actions">{open ? <ButtonLink href={link('learning', { member: person.id })}>ดูพอร์ต</ButtonLink> :
      <ButtonLink href={link('knowledge', { author: person.id })}>ดูโพสต์ที่แชร์</ButtonLink>}
      <Action name="help-consult" title="ขอคำปรึกษา" id={person.id} kind="primary" />{role === 'lead' && <Action name="help-assign" title="มอบหมายงาน" id={person.id} />}</div></article>;
}

export function FinderResults({ result, query, role, portfolioOpen }: FinderProps) {
  const params = new URLSearchParams(query);
  const searched = result.skills.must.length || result.skills.nice.length;
  const partial = result.people.length > 0 && !result.people.some((person) => !person.missing.length);
  return <>
    {result.source && <p className="finder-source">ค้นสำหรับ <TextLink href={helpSourceUrl(result.source)}>{result.source.title}</TextLink> ตรวจและแก้ทักษะก่อนส่งคำขอได้</p>}
    <Form result={result} params={params} />
    {!searched ? <p className="sub">{(result.source ? 'ยังไม่พบชื่อทักษะในรายการต้นทาง ' : '') + 'พิมพ์ปัญหาหรือทักษะที่ต้องการเพื่อเริ่มค้น'}</p> : <>
      <p role="status" className="result-count">{`พบ ${result.people.length} คน`}</p>
      {partial && <p className="work-permission">ยังไม่มีคนที่ตรงครบทุกทักษะ ด้านล่างคือคนที่ตรงบางส่วนและสิ่งที่ยังขาด</p>}
      <div className="person-grid">{result.people.length ? result.people.map((person) => <Person key={person.id} person={person} role={role} open={portfolioOpen.includes(person.id)} />) :
        <Empty message="ไม่พบคนที่ตรงจากข้อมูลที่คุณมีสิทธิ์เห็น ลองใช้ชื่อเครื่องมือหรือแท็กอื่น" illustrated />}</div>
      <p className="field-hint">{'เรียงตามจำนวนทักษะจำเป็นที่ตรง ผลงานที่เกี่ยวข้อง แล้วความพร้อมที่ระบุไว้ ไม่ใช้คะแนนจากหน้าอันดับ ' +
        (role === 'lead' ? '' : 'ผลของคุณใช้โพสต์ คำตอบที่ถูกเลือก ข้อเสนอ NDP พอร์ตที่เปิดให้ทีม และสิ่งที่เจ้าตัวระบุไว้')}</p></>}
  </>;
}
