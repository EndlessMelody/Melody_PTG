import { useState } from 'react';
import {
  Badge,
  Button,
  Card,
  Dialog,
  EmptyState,
  Eyebrow,
  Field,
  Notice,
  Tabs,
  type BadgeTone,
} from './ui';

const tones: BadgeTone[] = ['neutral', 'success', 'warning', 'accent', 'danger'];

/** Every primitive in one place, rendered once per area by src/pages/dev/ui.astro. */
export default function UiCatalog({ area }: { area: string }) {
  const [tab, setTab] = useState('overview');
  const [open, setOpen] = useState<false | 'center' | 'sheet'>(false);
  return (
    <div className="ui-catalog">
      <Eyebrow>{area}</Eyebrow>
      <h2>Primitives</h2>
      <div className="ui-catalog__grid">
        <Card as="section">
          <h3>Button</h3>
          <div className="ui-catalog__row">
            <Button>Primary</Button>
            <Button variant="quiet">Quiet</Button>
            <Button variant="danger">Danger</Button>
            <Button disabled>Disabled</Button>
            <Button variant="quiet" href="#catalog">
              Link
            </Button>
            <Button variant="quiet" icon aria-label="Thêm">
              +
            </Button>
          </div>
          <Button wide>Wide</Button>
        </Card>
        <Card as="section">
          <h3>Badge</h3>
          <div className="ui-catalog__row">
            {tones.map((tone) => (
              <Badge key={tone} tone={tone}>
                {tone}
              </Badge>
            ))}
          </div>
          <h3>Notice</h3>
          <Notice>Thông tin chung cho khách.</Notice>
          <Notice kind="success">Đã lưu.</Notice>
          <Notice kind="error">Không thể lưu. Vui lòng thử lại.</Notice>
        </Card>
        <Card as="section">
          <h3>Field</h3>
          <Field label="Tên khách" hint="Tên hiển thị trong booking.">
            <input defaultValue="Melody" />
          </Field>
          <Field label="Gói chụp" error="Chọn một gói.">
            <select defaultValue="">
              <option value="">Chọn gói</option>
              <option>Studio</option>
            </select>
          </Field>
        </Card>
        <Card as="section">
          <h3>Tabs</h3>
          <Tabs
            label="Ví dụ tab"
            active={tab}
            onChange={setTab}
            items={[
              { id: 'overview', label: 'Tổng quan' },
              { id: 'photos', label: 'Ảnh', count: 24 },
              { id: 'messages', label: 'Trao đổi', count: 3 },
            ]}
          />
          <p>Đang xem: {tab}</p>
          <h3>Dialog</h3>
          <div className="ui-catalog__row">
            <Button variant="quiet" onClick={() => setOpen('center')}>
              Mở dialog
            </Button>
            <Button variant="quiet" onClick={() => setOpen('sheet')}>
              Mở sheet
            </Button>
          </div>
        </Card>
        <Card as="section">
          <h3>Empty state</h3>
          <EmptyState title="Chưa có việc đang chờ khách." action={<Button>Tạo booking</Button>}>
            Khi khách gửi yêu cầu, việc sẽ xuất hiện ở đây.
          </EmptyState>
        </Card>
      </div>
      {open ? (
        <Dialog
          title="Ví dụ dialog"
          eyebrow="MELODY / UI"
          sheet={open === 'sheet'}
          onClose={() => setOpen(false)}
        >
          <p>Nội dung dialog. Esc, nút đóng hoặc bấm ra ngoài để đóng.</p>
          <Button onClick={() => setOpen(false)}>Xong</Button>
        </Dialog>
      ) : null}
    </div>
  );
}
