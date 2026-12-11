import './theme.css';
import './icons-life.generated.css';
import './docs/button-workbench.css';
import { Field } from './components/field/Field';
import { DatePicker } from './components/date-picker/DatePicker';
import { Toolbar } from './components/toolbar/Toolbar';
import { Fan } from './components/fan/Fan';
import { Sidebar } from './components/sidebar/Sidebar';
import { Mark } from './components/mark/Mark';
import { Chip } from './components/chip/Chip';
import { Folder } from './components/folder/Folder';
import { Calendar } from './components/calendar/Calendar';
import { LinkCard } from './components/link-card/LinkCard';
import { Link } from './components/link/Link';
import { CodeCard } from './components/code-card/CodeCard';
import { Checkbox } from './components/checkbox/Checkbox';
import { DeleteButton } from './components/button/Button';
import { IconButton } from './components/icon-button/IconButton';
import { Draw } from './components/draw/Draw';
import { Cue } from './components/cue/Cue';
import { ToolStrip } from './components/tool-strip/ToolStrip';
import { Scrubber } from './components/scrubber/Scrubber';
import { Switcher } from './components/switcher/Switcher';
import { Engraving } from './components/engraving/Engraving';
import { DropZone } from './components/drop-zone/DropZone';
import { Spinner } from './components/spinner/Spinner';
import { Settings } from './components/settings/Settings';
export function App() {
  return <main className="sheet-face menu-face engraved led-green toolbar-led lip-edge row-panel rule-self bg-page text-ink p-mu-space-24 gap-mu-group sheet-open bar-fade"><h1 className="type-stat">Kit</h1><Chip /><Folder /><Calendar /><p className="type-body text-ink2">Body</p><h2 className="type-doc-title perfect-preview">Docs</h2>
    <div className="p-[13px] [padding-inline:31px]">loose</div>
    <Field /><DatePicker /><Toolbar /><Fan /><Sidebar /><Mark /><LinkCard /><Link /><CodeCard /><Checkbox /><DeleteButton /><IconButton /><Draw ink="red" /><Cue /><ToolStrip /><Scrubber /><Switcher /><Engraving /><Settings /><Spinner /><DropZone /></main>;
}
