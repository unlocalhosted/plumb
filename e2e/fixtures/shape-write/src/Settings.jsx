import { Note } from './Note.jsx';

// A settings page as a model writes it: every label 14px (text-sm), and one written 13px by hand
export function Settings() {
  return (
    <main className="mx-auto max-w-2xl px-6 py-10 font-sans text-gray-900">
      <h1 className="mb-3 text-3xl font-semibold">Settings</h1>
      <p className="mb-8 pl-[5px] text-base">Choose how the dispatch board reads for you and for the drivers on your team.</p>
      <div className="flex justify-between border-b border-gray-200 py-2"><span className="text-sm">Display name</span><span className="text-sm text-gray-500">Northwind</span></div>
      <div className="flex justify-between border-b border-gray-200 py-2"><span className="text-sm">Email address</span><span className="text-sm text-gray-500">ops@northwind.test</span></div>
      <div className="flex justify-between border-b border-gray-200 py-2"><span className="text-sm">Time zone</span><span className="text-sm text-gray-500">Europe/Berlin</span></div>
      <div className="flex justify-between border-b border-gray-200 py-2"><span className="text-sm">Language</span><span className="text-sm text-gray-500">English</span></div>
      <div className="flex justify-between border-b border-gray-200 py-2"><span className="text-[13px]">Week starts on</span><span className="text-sm text-gray-500">Monday</span></div>
      <div className="flex justify-between border-b border-gray-200 py-2"><span className="text-sm">Date format</span><span className="text-sm text-gray-500">31/12/2026</span></div>
      <div className="flex justify-between border-b border-gray-200 py-2"><span className="text-sm">Units</span><span className="text-sm text-gray-500">Metric</span></div>
      <div className="flex justify-between border-b border-gray-200 py-2"><span className="text-sm">Currency</span><span className="text-sm text-gray-500">Euro</span></div>
      <Note>Saved automatically</Note>
    </main>
  );
}
