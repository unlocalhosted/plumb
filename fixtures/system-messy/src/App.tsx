import './index.css';

export function App() {
  return (
    <main className="bg-white p-med text-grey-1">
      <h1 className="text-l text-grey-1">Orders</h1>
      <h2 className="text-j text-grey-2 mb-[19px]">This week</h2>
      <h3 className="text-h text-grey-1">Open</h3>
      <p className="text-e text-grey-3 mt-small">Everything placed since Monday.</p>
      <p className="text-[15px] text-grey-4 mt-[9px]">Updated a minute ago.</p>
      <ul className="mt-big flex flex-col gap-[10px]">
        <li className="p-[12px] border border-[#e5e5e5] rounded-[6px] text-d">Order 1042</li>
        <li className="p-medium border border-[#e6e6e6] rounded-[7px] text-[14px]">Order 1043</li>
        <li className="px-[17px] py-small border border-[#e5e5e5] text-d text-grey-5">Order 1044</li>
      </ul>
      <button className="mt-huge px-big py-[11px] bg-blue text-white rounded-[6px] text-c">New order</button>
      <a className="text-blue-2 text-b ml-tiny">See all</a>
      <footer className="mt-[40px] text-a text-grey-5 p-[16px] gap-[24px] flex">© Shop</footer>
    </main>
  );
}
