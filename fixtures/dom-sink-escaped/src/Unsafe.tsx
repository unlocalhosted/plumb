import { wrap } from './wrap';

export function Label({ label }: { label: string }) {
  return <span dangerouslySetInnerHTML={{ __html: wrap(label) }} />;
}
export function Raw({ html }: { html: string }) {
  return <div dangerouslySetInnerHTML={{ __html: html }} />;
}
export function Lines({ text }: { text: string }) {
  return <p dangerouslySetInnerHTML={{ __html: text.replace(/\n/g, '<br>') }} />;
}
import { link, render } from './highlight';
import logo from './mark.svg?raw';
export function Once({ text }: { text: string }) {
  return <p dangerouslySetInnerHTML={{ __html: text.replace(/</, '&lt;') }} />;
}
export function Blocklist({ text }: { text: string }) {
  return <p dangerouslySetInnerHTML={{ __html: text.replace(/<script>/gi, '&lt;script&gt;') }} />;
}
export function Link({ title, url }: { title: string; url: string }) {
  return <p dangerouslySetInnerHTML={{ __html: link(title, url) }} />;
}
export function Rendered({ text }: { text: string }) {
  return <p dangerouslySetInnerHTML={{ __html: render(text, true) }} />;
}
export function Logo({ logo }: { logo: string }) {
  return <i dangerouslySetInnerHTML={{ __html: logo }} />;
}
