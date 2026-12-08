// The same markup and class names as the shared helpers of the old screens (ui/core/common.js).
import type { ReactNode } from 'react';

export const Icon = ({ name }: { name: string }) =>
  <img className="baai-icon" src={`/assets/baai/pixel/icons/${name}.webp`} width="24" height="24" alt="" />;

export const Mascot = ({ name, eager = false }: { name: string; eager?: boolean }) =>
  <img className="baai-mascot" src={`/assets/baai/pixel/mascot/bee-${name}.webp`} width="256" height="256" alt=""
    decoding="async" loading={eager ? undefined : 'lazy'} />;

export const Heading = ({ title, description }: { title: string; description: string }) =>
  <header className="heading"><div className="heading-copy"><h1 tabIndex={-1}>{title}</h1><p className="sub">{description}</p></div></header>;

export const ButtonLink = ({ href, children, kind = 'secondary', icon }: { href: string; children: ReactNode; kind?: string; icon?: string }) =>
  <a className={`btn ${kind}`} href={href}>{icon && <Icon name={icon} />}{children}</a>;

export const TextLink = ({ href, children }: { href: string; children: ReactNode }) =>
  <a className="textbtn" href={href}>{children}</a>;

/** A button the shell answers: its click handlers read `data-action` and `data-id`. */
export const ActionButton = ({ action, id = '', children }: { action: string; id?: string; children: ReactNode }) =>
  <button type="button" className="btn secondary" data-action={action} data-id={id}>{children}</button>;

export interface Choice { value: string; title: string }

export const Options = ({ choices, placeholder }: { choices: Choice[]; placeholder?: string }) => <>
  {placeholder && <option value="">{placeholder}</option>}
  {choices.map(({ value, title }) => <option key={value} value={value}>{title}</option>)}
</>;
