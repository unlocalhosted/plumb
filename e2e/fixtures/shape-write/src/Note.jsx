// one line of JSX drawn on both pages: on the settings page it is one label among many 14px ones, on the about page
// the only small text there is
export function Note({ children }) {
  return <p className="mt-6 text-[13px] text-gray-500">{children}</p>;
}
