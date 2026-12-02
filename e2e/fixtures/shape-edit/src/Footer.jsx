// the page's last line: drawn by a file of its own, which no edit above it should touch
export function Footer() {
  return (
    <footer className="mt-s10 flex items-center justify-between border-t border-gray-200 pt-s4 text-caption text-gray-500">
      <span>Kept by the survey team</span>
      <span>Updated weekly</span>
    </footer>
  );
}
