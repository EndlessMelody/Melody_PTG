import { useRef, useState } from 'react';
import type { Attachment } from '../../lib/portal/client-upgrade';
import { ActionButton, Field, Form, Empty, value } from './ui';
import { dateTime } from '../../lib/portal/types';
import { attachmentUrl, uploadClientFile, type UpgradeProps } from './upgrade-ui';
export default function Conversation({ detail, admin, command }: UpgradeProps) {
  const b = detail.booking,
    messages = detail.messages,
    attachments = detail.upgrade?.attachments || [];
  const [reply, setReply] = useState<string | null>(null),
    [draftFiles, setDraftFiles] = useState<Attachment[]>(detail.upgrade?.draft_attachments || []),
    [page, setPage] = useState(0);
  const [selectedFiles, setSelectedFiles] = useState<string[]>([]);
  const files = useRef<HTMLInputElement>(null);
  const pageCount = Math.max(1, Math.ceil(messages.length / 20));
  const currentPage = Math.min(page, pageCount - 1);
  const visible = messages.slice(
    Math.max(0, messages.length - (currentPage + 1) * 20),
    messages.length - currentPage * 20,
  );
  return (
    <section className="ui-card p-stack" aria-label="Hội thoại buổi chụp">
      <h3>Cùng trao đổi</h3>
      <p>Lưu lời nhắn, reference và thông tin cần thống nhất cho buổi chụp.</p>
      {admin ? (
        <details>
          <summary>Đã trả lời khách qua kênh khác</summary>
          <Form
            label="Ghi nhận đã phản hồi ngoài portal"
            onSave={(f) => command('message_resolve', { note: value(f, 'note') })}
          >
            <Field label="Kênh và nội dung đã phản hồi">
              <textarea name="note" required maxLength={1000} />
            </Field>
          </Form>
        </details>
      ) : null}
      {messages.length ? (
        <>
          <div className="p-thread p-conversation-thread">
            {visible.map((m) => (
              <article
                key={m.id}
                id={`message-${m.id}`}
                className={`p-message p-message--${m.actor}`}
              >
                <div>
                  <strong>
                    {m.actor === 'system'
                      ? 'Trợ lý Studio · tự động'
                      : m.actor === 'admin'
                        ? 'Melody'
                        : b.name}
                  </strong>
                  <time>{dateTime(m.created_at)}</time>
                </div>
                {m.reply_to ? (
                  <blockquote>
                    Trả lời:{' '}
                    {messages.find((p) => p.id === m.reply_to)?.body.slice(0, 180) ||
                      'Tin nhắn trước'}
                  </blockquote>
                ) : null}
                <p className="p-prewrap">{m.body}</p>
                <div className="p-attachment-list">
                  {attachments
                    .filter((a) => a.message_id === m.id)
                    .map((a) => (
                      <a
                        href={attachmentUrl(a.id, b.id, admin)}
                        target="_blank"
                        rel="noopener noreferrer"
                        key={a.id}
                      >
                        {a.content_type.startsWith('image/') ? (
                          <img
                            src={attachmentUrl(a.id, b.id, admin)}
                            alt={a.filename}
                            width="120"
                            height="90"
                            loading="lazy"
                          />
                        ) : null}
                        <span>{a.filename}</span>
                      </a>
                    ))}
                </div>
                {m.actor !== 'system' ? (
                  <button
                    type="button"
                    className="ui-button ui-button--quiet"
                    onClick={() => {
                      setReply(m.id);
                      document.getElementById(`reply-body-${b.id}`)?.focus();
                    }}
                  >
                    Trả lời tin nhắn
                  </button>
                ) : null}
              </article>
            ))}
          </div>
          <div className="p-pagination">
            <button
              type="button"
              className="ui-button"
              disabled={!currentPage}
              onClick={() => setPage((p) => p - 1)}
            >
              Mới hơn
            </button>
            <span>
              {currentPage + 1}/{pageCount}
            </span>
            <button
              type="button"
              className="ui-button"
              disabled={currentPage + 1 >= pageCount}
              onClick={() => setPage((p) => p + 1)}
            >
              Cũ hơn
            </button>
          </div>
        </>
      ) : (
        <Empty title="Bắt đầu từ một lời nhắn." />
      )}
      {reply ? (
        <div className="p-note">
          <p>Đang trả lời: {messages.find((m) => m.id === reply)?.body.slice(0, 200)}</p>
          <button
            className="ui-button ui-button--quiet"
            type="button"
            onClick={() => setReply(null)}
          >
            Bỏ trả lời
          </button>
        </div>
      ) : null}
      <div className="p-actions">
        <Field label="Tệp đính kèm · ảnh hoặc PDF, tối đa 3 MB/tệp">
          <input
            ref={files}
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp,image/avif,application/pdf"
          />
        </Field>
        <ActionButton
          onClick={async () => {
            const pending = [...(files.current?.files || [])];
            if (!pending.length) throw new Error('Hãy chọn tệp cần gửi.');
            if (pending.length + selectedFiles.length > 5)
              throw new Error('Mỗi tin nhắn tối đa 5 tệp.');
            for (const file of pending) {
              const attachment = await uploadClientFile(file, b.id, admin, 'message');
              setDraftFiles((a) => [...a, attachment]);
              setSelectedFiles((a) => [...a, attachment.id]);
            }
            if (files.current) files.current.value = '';
          }}
        >
          Tải tệp đính kèm
        </ActionButton>
      </div>
      {draftFiles.length ? (
        <div className="p-checklist">
          {draftFiles.map((a) => (
            <label key={a.id}>
              <input
                type="checkbox"
                checked={selectedFiles.includes(a.id)}
                disabled={!selectedFiles.includes(a.id) && selectedFiles.length >= 5}
                onChange={(e) =>
                  setSelectedFiles((v) =>
                    e.target.checked ? [...v, a.id] : v.filter((id) => id !== a.id),
                  )
                }
              />
              <span>{a.filename}</span>
            </label>
          ))}
        </div>
      ) : null}
      <Form
        reset
        onSave={async (f) => {
          await command('message', {
            body: value(f, 'body'),
            reply_to: reply,
            attachments: selectedFiles,
          });
          setDraftFiles((a) => a.filter((f) => !selectedFiles.includes(f.id)));
          setSelectedFiles([]);
          setReply(null);
          setPage(0);
        }}
        label="Gửi lời nhắn"
      >
        <Field label="Lời nhắn">
          <textarea
            id={`reply-body-${b.id}`}
            name="body"
            maxLength={5000}
            rows={3}
            required
            placeholder="Concept, reference hoặc điều bạn muốn Melody lưu ý…"
          />
        </Field>
      </Form>
    </section>
  );
}
