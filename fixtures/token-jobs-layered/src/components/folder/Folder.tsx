// the flap's height is a size: near 110 is no reason to place the tab with it; the same value is
export function Folder() {
  return <div className="h-folder-flap-height"><span className="absolute top-[110px]">tab</span><span className="sticky top-[108px]">bar</span></div>;
}
