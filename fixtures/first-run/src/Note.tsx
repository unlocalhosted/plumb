// fixed markup from a function declared in the file: nothing in it comes from outside
function legalNote() {
  const year = 2026;
  return `<small>© ${year} Kit. All rights reserved.</small>`;
}

export function Note({ html }: { html: string }) {
  return (
    <footer>
      <div dangerouslySetInnerHTML={{ __html: legalNote() }} />
      <div dangerouslySetInnerHTML={{ __html: html }} />
    </footer>
  );
}
