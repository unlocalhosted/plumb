// one line of JSX drawn on two routes: on the home page one small label among many 14px ones, on the pricing page
// the only small text there is
export function Note({ children }) {
  return <p className="mt-6 text-[13px] text-gray-500">{children}</p>;
}
