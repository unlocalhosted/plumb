import { useId, useMemo } from 'react';
import { tint } from './tint';
import { ICONS } from './icons';
import body from './mark.svg?raw';

export function CodeCard({ code }: { code: string }) {
  return <pre dangerouslySetInnerHTML={{ __html: tint(code) }} />;
}
export function Icon({ name }: { name: keyof typeof ICONS }) {
  const html = useMemo(() => ICONS[name], [name]);
  return <span dangerouslySetInnerHTML={{ __html: html }} />;
}
export function Mark() {
  const uid = useId();
  return <span dangerouslySetInnerHTML={{ __html: body.replace(/&-/g, `${uid}-`) }} />;
}
export function Note({ text }: { text: string }) {
  return <p dangerouslySetInnerHTML={{ __html: text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\n/g, '<br>') }} />;
}
import { highlight } from './highlight.js';
export function Snippet({ code }: { code: string }) {
  return <pre dangerouslySetInnerHTML={{ __html: highlight(code) }} />;
}
