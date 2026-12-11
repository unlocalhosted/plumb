// Every element here is a mistake token-jobs must catch.
export function Bad({ active }: { active: boolean }) {
  return (
    <main>
      <h1 className="text-line">Heading painted with the border colour</h1>
      <div className="bg-on-accent p-4 text-fg">Card filled with the words-on-brand colour</div>
      <input className="bg-on-accent" />
      <button className="bg-accent text-fg">Brand fill with page words</button>
      <div className="bg-surface text-on-accent">Surface with words meant for the brand</div>
      <button className="bg-surface text-fg hover:bg-accent">Hover turns the fill brand, words stay</button>
      <div className="p-(--spacing-sidebar) gap-(--spacing-sidebar)">Page measure used as padding</div>
      <div className="pl-(--spacing-card-icon-nudge)">Card's private nudge outside Card</div>
      <div className="z-(--z-card-badge)">Card's private z outside Card</div>
      <div className="bg-white text-black">Dead Tailwind colours</div>
      <div className="z-[30] p-[13px] bg-[#ffffff]">Raw values</div>
    </main>
  );
}
