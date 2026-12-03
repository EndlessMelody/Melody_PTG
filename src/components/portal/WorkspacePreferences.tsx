import {
  Children,
  createContext,
  isValidElement,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import StudioIcon from './StudioIcon';
import { Field, Notice } from './ui';

export const workspacePanels = {
  tasks: 'Việc cần xử lý',
  waiting: 'Đang chờ khách',
  calendar: 'Lịch sắp tới',
  promotion: 'Promotion',
  ready: 'Sẵn sàng hậu kỳ',
  revenue: 'Thu nhập & công nợ',
  campaigns: 'Campaign đang chạy',
  reminders: 'Trợ lý vận hành',
};
type PanelId = keyof typeof workspacePanels;
type Panel = { id: PanelId; visible: boolean; collapsed: boolean };
type Preferences = {
  collapsed: boolean;
  background: string;
  shade: number;
  blur: number;
  density: 'comfortable' | 'compact';
  preset: string;
  panels: Panel[];
  workFilter: string;
  workLayout: string;
  workSort: string;
  savedPresets: {
    name: string;
    panels: Panel[];
    workFilter: string;
    workLayout: string;
    workSort: string;
  }[];
};
const storageKey = 'melody:studio-workspace:v1';
export const defaultWorkspace = (): Preferences => ({
  collapsed: false,
  background: '',
  shade: 82,
  blur: 16,
  density: 'comfortable',
  preset: 'studio',
  workFilter: 'active',
  workLayout: 'grid',
  workSort: 'deadline',
  savedPresets: [],
  panels: (Object.keys(workspacePanels) as PanelId[]).map((id) => ({
    id,
    visible: true,
    collapsed: false,
  })),
});
function normalize(raw: Partial<Preferences>): Preferences {
  const defaults = defaultWorkspace();
  const ids = new Set<string>();
  const panels: Panel[] = [];
  if (Array.isArray(raw.panels))
    for (const panel of raw.panels) {
      if (!panel || !Object.hasOwn(workspacePanels, panel.id) || ids.has(panel.id)) continue;
      ids.add(panel.id);
      panels.push({
        id: panel.id,
        visible: panel.visible !== false,
        collapsed: panel.collapsed === true,
      });
    }
  for (const panel of defaults.panels) if (!ids.has(panel.id)) panels.push(panel);
  return {
    ...defaults,
    panels,
    workFilter: typeof raw.workFilter === 'string' ? raw.workFilter : 'active',
    workLayout: raw.workLayout === 'table' ? 'table' : 'grid',
    workSort: ['deadline', 'newest', 'retouch'].includes(raw.workSort || '')
      ? raw.workSort!
      : 'deadline',
    savedPresets: Array.isArray(raw.savedPresets)
      ? raw.savedPresets
          .slice(0, 20)
          .filter(
            (p) => p && typeof p.name === 'string' && p.name.trim() && Array.isArray(p.panels),
          )
          .map((p) => ({
            name: p.name.slice(0, 60),
            workFilter: typeof p.workFilter === 'string' ? p.workFilter : 'active',
            workLayout: p.workLayout === 'table' ? 'table' : 'grid',
            workSort: ['deadline', 'newest', 'retouch'].includes(p.workSort || '')
              ? p.workSort
              : 'deadline',
            panels: defaults.panels
              .map((panel) => {
                const saved = p.panels.find((s) => s?.id === panel.id);
                return saved
                  ? {
                      id: panel.id,
                      visible: saved.visible !== false,
                      collapsed: saved.collapsed === true,
                    }
                  : panel;
              })
              .sort(
                (a, b) =>
                  p.panels.findIndex((s) => s?.id === a.id) -
                  p.panels.findIndex((s) => s?.id === b.id),
              ),
          }))
      : [],
    collapsed: raw.collapsed === true,
    background:
      typeof raw.background === 'string' && /^data:image\/webp;base64,/.test(raw.background)
        ? raw.background
        : '',
    shade:
      typeof raw.shade === 'number' && Number.isFinite(raw.shade)
        ? Math.max(65, Math.min(96, raw.shade))
        : defaults.shade,
    blur:
      typeof raw.blur === 'number' && Number.isFinite(raw.blur)
        ? Math.max(0, Math.min(32, raw.blur))
        : defaults.blur,
    density: raw.density === 'compact' ? 'compact' : 'comfortable',
    preset: ['studio', 'focus', 'promotion', 'custom', 'reception', 'shoot', 'retouch'].includes(
      raw.preset || '',
    )
      ? raw.preset!
      : 'studio',
  };
}
export function useWorkspacePreferences() {
  const [preferences, setPreferences] = useState(defaultWorkspace);
  const [warning, setWarning] = useState('');
  useEffect(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) setPreferences(normalize(JSON.parse(saved)));
    } catch {
      setWarning('Chưa đọc được tùy chỉnh đã lưu. Anh vẫn có thể tùy chỉnh phiên này.');
    }
  }, []);
  function update(change: (current: Preferences) => Preferences) {
    setPreferences((current) => change(current));
  }
  // Persist after render; never perform storage writes in a React state updater.
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    setLoaded(true);
  }, []);
  useEffect(() => {
    if (!loaded) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify(preferences));
      setWarning('');
    } catch {
      setWarning(
        'Bộ nhớ trình duyệt chưa lưu được tùy chỉnh. Thay đổi hiện chỉ áp dụng cho phiên này; anh có thể thử bỏ ảnh nền.',
      );
    }
  }, [preferences, loaded]);
  return { preferences, update, warning };
}
type Workspace = ReturnType<typeof useWorkspacePreferences>;
export const WorkspaceContext = createContext<Workspace | null>(null);
export function useWorkspaceFilter(): [string, (next: string) => void] {
  const workspace = useContext(WorkspaceContext);
  const [filter, setFilter] = useState('active');
  useEffect(() => {
    const read = () => {
      const value = new URLSearchParams(location.search).get('workfilter');
      setFilter(value || workspace?.preferences.workFilter || 'active');
    };
    read();
    window.addEventListener('melody:studio-location', read);
    return () => window.removeEventListener('melody:studio-location', read);
  }, [workspace?.preferences.workFilter]);
  return [
    filter,
    (next) => {
      setFilter(next);
      workspace?.update((current) => ({ ...current, workFilter: next }));
      const url = new URL(location.href);
      url.searchParams.set('workfilter', next);
      history.replaceState({}, '', url);
      window.dispatchEvent(new Event('melody:studio-tab'));
    },
  ];
}
export function WorkspacePanels({ children }: { children: ReactNode }) {
  const workspace = useContext(WorkspaceContext);
  const order = workspace?.preferences.panels.map((panel) => panel.id) || [];
  const panels = Children.toArray(children).filter(isValidElement<{ id: PanelId }>);
  panels.sort((a, b) => order.indexOf(a.props.id) - order.indexOf(b.props.id));
  return <div className="studio-dashboard-grid">{panels}</div>;
}
export function WorkspacePanel({ id, children }: { id: PanelId; children: ReactNode }) {
  const workspace = useContext(WorkspaceContext);
  const index = workspace?.preferences.panels.findIndex((panel) => panel.id === id) ?? 0;
  const panel = workspace?.preferences.panels[index];
  if (panel?.visible === false) return null;
  return (
    <div className={`studio-dock-panel studio-dock-${id}`} style={{ order: index }}>
      <div className="studio-panel-bar">
        <span>
          <StudioIcon
            name={
              id === 'tasks'
                ? 'bookings'
                : id === 'waiting'
                  ? 'customers'
                  : id === 'promotion'
                    ? 'content'
                    : 'calendar'
            }
            size={15}
          />
          {workspacePanels[id]}
        </span>
        <button
          type="button"
          className="studio-icon-button"
          aria-label={`${panel?.collapsed ? 'Mở' : 'Thu gọn'} panel ${workspacePanels[id]}`}
          aria-expanded={!panel?.collapsed}
          onClick={() =>
            workspace?.update((current) => ({
              ...current,
              panels: current.panels.map((p) =>
                p.id === id ? { ...p, collapsed: !p.collapsed } : p,
              ),
            }))
          }
        >
          <StudioIcon name={panel?.collapsed ? 'plus' : 'minus'} size={16} />
        </button>
      </div>
      <div
        className="studio-panel-reveal"
        inert={panel?.collapsed || undefined}
        style={{ gridTemplateRows: panel?.collapsed ? '0fr' : '1fr' }}
      >
        <div className="studio-panel-content">{children}</div>
      </div>
    </div>
  );
}
async function backgroundImage(file: File): Promise<string> {
  if (!['image/jpeg', 'image/png', 'image/webp', 'image/avif'].includes(file.type))
    throw new Error('Chọn ảnh JPG, PNG, WebP hoặc AVIF.');
  if (file.size > 20 * 1024 * 1024) throw new Error('Chọn ảnh dưới 20 MB nhé anh.');
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, 1920 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Trình duyệt chưa xử lý được ảnh này.');
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/webp', 0.8);
  } finally {
    bitmap.close();
  }
}
export function WorkspaceSettings({ workspace }: { workspace: Workspace }) {
  const { preferences: prefs, update, warning } = workspace;
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [presetName, setPresetName] = useState('');
  return (
    <div className="p-stack studio-workspace-settings">
      <p>
        Thiết kế bàn làm việc theo cách của anh. Tùy chỉnh và ảnh nền được lưu trên trình duyệt này.
      </p>
      {warning ? <Notice kind="error">{warning}</Notice> : null}
      <Field label="Bố cục làm việc">
        <select
          value={prefs.preset}
          onChange={(event) => {
            const preset = event.target.value;
            const url = new URL(location.href);
            for (const key of ['workfilter', 'sort', 'layout']) url.searchParams.delete(key);
            history.replaceState({}, '', url);
            window.dispatchEvent(new Event('melody:studio-tab'));
            if (preset.startsWith('saved:')) {
              const saved = prefs.savedPresets[Number(preset.slice(6))];
              if (saved)
                update((current) => ({
                  ...current,
                  panels: structuredClone(saved.panels),
                  workFilter: saved.workFilter,
                  workSort: saved.workSort,
                  workLayout: saved.workLayout,
                  preset: 'custom',
                }));
              return;
            }
            update((current) => ({
              ...current,
              preset,
              workSort: 'deadline',
              workLayout: 'grid',
              workFilter:
                preset === 'retouch' ? 'ready' : preset === 'reception' ? 'action' : 'active',
              panels: defaultWorkspace()
                .panels.map((panel) => ({
                  ...panel,
                  visible:
                    preset === 'focus'
                      ? ['tasks', 'calendar'].includes(panel.id)
                      : preset === 'reception'
                        ? ['tasks', 'waiting', 'revenue', 'reminders'].includes(panel.id)
                        : preset === 'shoot'
                          ? ['calendar', 'tasks', 'waiting'].includes(panel.id)
                          : preset === 'retouch'
                            ? ['ready', 'tasks', 'reminders'].includes(panel.id)
                            : preset === 'promotion'
                              ? ['promotion', 'campaigns', 'revenue'].includes(panel.id)
                              : true,
                }))
                .sort((a, b) =>
                  preset === 'promotion'
                    ? Number(b.id === 'promotion') - Number(a.id === 'promotion')
                    : 0,
                ),
            }));
          }}
        >
          <option value="studio">Studio · tổng quan</option>
          <option value="focus">Tập trung · việc & lịch</option>
          <option value="promotion">Promotion · nội dung trước</option>
          <option value="reception">Tiếp khách</option>
          <option value="shoot">Buổi chụp</option>
          <option value="retouch">Hậu kỳ</option>
          {prefs.savedPresets.map((preset, index) => (
            <option key={preset.name} value={`saved:${index}`}>
              {preset.name}
            </option>
          ))}
          <option value="custom" disabled>
            Tùy chỉnh của anh
          </option>
        </select>
      </Field>
      <div className="studio-panel-options">
        <Field label="Tên preset riêng">
          <input
            value={presetName}
            maxLength={60}
            onChange={(e) => setPresetName(e.target.value)}
            placeholder="Ví dụ: Hậu kỳ cuối tuần"
          />
        </Field>
        <button
          type="button"
          className="p-button p-button--quiet"
          disabled={
            !presetName.trim() ||
            (prefs.savedPresets.length >= 20 &&
              !prefs.savedPresets.some((p) => p.name === presetName.trim()))
          }
          onClick={() => {
            const name = presetName.trim();
            update((current) => ({
              ...current,
              savedPresets: [
                ...current.savedPresets.filter((p) => p.name !== name),
                {
                  name,
                  panels: structuredClone(current.panels),
                  workFilter: current.workFilter,
                  workSort: current.workSort,
                  workLayout: current.workLayout,
                },
              ],
            }));
            setPresetName('');
          }}
        >
          Lưu bố cục & bộ lọc thành preset
        </button>
        {prefs.savedPresets.map((preset) => (
          <div className="p-row" key={preset.name}>
            <span>{preset.name}</span>
            <button
              type="button"
              className="p-button p-button--quiet"
              aria-label={`Xóa preset ${preset.name}`}
              onClick={() =>
                update((current) => ({
                  ...current,
                  savedPresets: current.savedPresets.filter((p) => p.name !== preset.name),
                }))
              }
            >
              Xóa
            </button>
          </div>
        ))}
        <h3>Panel trên bàn làm việc</h3>
        {prefs.panels.map((panel, index) => (
          <div className="studio-panel-option" key={panel.id}>
            <label>
              <input
                type="checkbox"
                checked={panel.visible}
                onChange={(event) => {
                  const visible = event.target.checked;
                  update((current) => ({
                    ...current,
                    preset: 'custom',
                    panels: current.panels.map((p) => (p.id === panel.id ? { ...p, visible } : p)),
                  }));
                }}
              />
              {workspacePanels[panel.id]}
            </label>
            <div>
              {([-1, 1] as const).map((direction) => (
                <button
                  type="button"
                  className="studio-icon-button"
                  key={direction}
                  disabled={index + direction < 0 || index + direction >= prefs.panels.length}
                  aria-label={`${direction === -1 ? 'Đưa lên' : 'Đưa xuống'} panel ${workspacePanels[panel.id]}`}
                  onClick={() =>
                    update((current) => {
                      const panels = [...current.panels];
                      [panels[index], panels[index + direction]] = [
                        panels[index + direction]!,
                        panels[index]!,
                      ];
                      return { ...current, panels, preset: 'custom' };
                    })
                  }
                >
                  <StudioIcon name={direction === -1 ? 'up' : 'down'} size={16} />
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
      <Field label="Ảnh nền riêng · JPG, PNG, WebP, AVIF (tối đa 20 MB)">
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp,image/avif"
          disabled={loading}
          onChange={async (event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (!file) return;
            setLoading(true);
            setError('');
            try {
              const background = await backgroundImage(file);
              update((current) => ({ ...current, background }));
            } catch (e) {
              setError(e instanceof Error ? e.message : 'Chưa đọc được ảnh.');
            } finally {
              setLoading(false);
            }
          }}
        />
      </Field>
      {loading ? <p role="status">Đang chuẩn bị ảnh nền…</p> : null}
      {error ? <Notice kind="error">{error}</Notice> : null}
      {prefs.background ? (
        <div className="studio-background-preview">
          <img src={prefs.background} alt="Ảnh nền bàn làm việc hiện tại" />
          <button
            className="p-button p-button--quiet"
            type="button"
            onClick={() => update((current) => ({ ...current, background: '' }))}
          >
            Bỏ ảnh nền
          </button>
        </div>
      ) : null}
      <Field label={`Độ phủ tối · ${prefs.shade}%`}>
        <input
          type="range"
          min="65"
          max="96"
          value={prefs.shade}
          onChange={(event) => {
            const shade = Number(event.target.value);
            update((current) => ({ ...current, shade }));
          }}
        />
      </Field>
      <Field label={`Độ mờ kính · ${prefs.blur}px`}>
        <input
          type="range"
          min="0"
          max="32"
          value={prefs.blur}
          onChange={(event) => {
            const blur = Number(event.target.value);
            update((current) => ({ ...current, blur }));
          }}
        />
      </Field>
      <Field label="Khoảng cách giao diện">
        <select
          value={prefs.density}
          onChange={(event) => {
            const density = event.target.value as Preferences['density'];
            update((current) => ({ ...current, density }));
          }}
        >
          <option value="comfortable">Thoải mái</option>
          <option value="compact">Gọn hơn</option>
        </select>
      </Field>
      <button
        type="button"
        className="p-button p-button--quiet"
        onClick={() => update(defaultWorkspace)}
      >
        Khôi phục workspace mặc định
      </button>
    </div>
  );
}
