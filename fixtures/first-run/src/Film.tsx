export function Film() {
  return (
    <div className="relative bg-fg">
      <div className="absolute inset-0 bg-gradient-to-b from-transparent to-black/60" />
      <div className="h-1 bg-white/30 hover:bg-white/30" />
      <button className="rounded-full bg-white text-black px-3">Play</button>
      <button className="text-white bg-white/15">Next</button>
    </div>
  );
}
