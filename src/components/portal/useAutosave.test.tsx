// @vitest-environment jsdom
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useAutosave } from './useAutosave';
import { ApiError } from './ui';
import { loadDraft } from '../../lib/portal/draft-storage';
vi.mock('../../lib/portal/draft-storage', () => ({
  loadDraft: vi.fn(async () => undefined),
  writeDraft: vi.fn(async () => {}),
  removeDraft: vi.fn(async () => {}),
}));
afterEach(() => vi.useRealTimers());
describe('autosave coordination', () => {
  it('upgrades an older local draft before recovery while keeping its revision', async () => {
    vi.mocked(loadDraft).mockResolvedValueOnce({
      key: 'test:upgrade',
      value: { text: 'local edit' },
      version: 4,
      updated: Date.now(),
    });
    const save = vi.fn().mockResolvedValue({ version: 5 });
    const { result } = renderHook(() =>
      useAutosave({
        initial: { text: 'server', devices: [] as string[] },
        version: 4,
        storageKey: 'test:upgrade',
        save,
        normalize: (value) => ({ ...value, devices: value.devices || [] }),
      }),
    );
    await waitFor(() => expect(result.current.recovery).not.toBeNull());
    expect(result.current.recovery!.value).toEqual({ text: 'local edit', devices: [] });
    await act(async () => {
      result.current.restore(true);
      await result.current.flush();
    });
    expect(save).toHaveBeenCalledWith({ text: 'local edit', devices: [] }, 4);
  });
  it('persists the initial fallback when a production database has no draft yet', async () => {
    const save = vi.fn().mockResolvedValue({ version: 1 });
    const { result } = renderHook(() =>
      useAutosave({
        initial: 'default content',
        initialSaved: false,
        version: 0,
        storageKey: 'test:first-draft',
        save,
      }),
    );
    await waitFor(() => expect(result.current.ready).toBe(true));
    await act(async () => {
      await result.current.flush();
    });
    expect(save).toHaveBeenCalledWith('default content', 0);
    expect(result.current.getVersion()).toBe(1);
  });
  it('serializes edits made while a save is pending and never rolls back to an older prop', async () => {
    let release: ((v: { version: number }) => void) | undefined;
    const save = vi
      .fn()
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            release = resolve;
          }),
      )
      .mockResolvedValue({ version: 2 });
    const { result, rerender } = renderHook(
      ({ initial, version }) =>
        useAutosave({ initial, version, storageKey: 'test:serialized', save }),
      { initialProps: { initial: 'original', version: 0 } },
    );
    await waitFor(() => expect(result.current.ready).toBe(true));
    act(() => result.current.change('first'));
    let pending: Promise<void> | undefined;
    act(() => {
      pending = result.current.flush();
    });
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
    act(() => result.current.change('second'));
    await act(async () => {
      release!({ version: 1 });
      await pending;
    });
    expect(save.mock.calls.map((call) => call.slice(0, 2))).toEqual([
      ['first', 0],
      ['second', 1],
    ]);
    rerender({ initial: 'original', version: 0 });
    expect(result.current.value).toBe('second');
    expect(result.current.getVersion()).toBe(2);
  });
  it('recovers a committed save whose acknowledgement was lost without overwriting the server', async () => {
    const save = vi.fn().mockRejectedValue(new ApiError('stale', 409, 'VERSION_CONFLICT'));
    const reload = vi.fn().mockResolvedValue({ value: 'same edit', version: 4 });
    const { result } = renderHook(() =>
      useAutosave({ initial: 'old', version: 3, storageKey: 'test:ack', save, reload }),
    );
    await waitFor(() => expect(result.current.ready).toBe(true));
    act(() => result.current.change('same edit'));
    await act(async () => {
      await result.current.flush();
    });
    expect(result.current.blocked).toBe(false);
    expect(result.current.state).toBe('Đã lưu');
    expect(result.current.getVersion()).toBe(4);
    expect(save).toHaveBeenCalledTimes(1);
  });
  it('stops on differing server content until the user chooses a version', async () => {
    const save = vi.fn().mockRejectedValue(new ApiError('stale', 409, 'VERSION_CONFLICT'));
    const reload = vi.fn().mockResolvedValue({ value: 'another tab', version: 4 });
    const { result } = renderHook(() =>
      useAutosave({ initial: 'old', version: 3, storageKey: 'test:conflict', save, reload }),
    );
    await waitFor(() => expect(result.current.ready).toBe(true));
    act(() => result.current.change('my edit'));
    await act(async () => {
      await expect(result.current.flush()).rejects.toThrow('stale');
    });
    expect(result.current.blocked).toBe(true);
    expect(result.current.value).toBe('my edit');
    expect(save).toHaveBeenCalledTimes(1);
    act(() => result.current.resolve({ value: 'another tab', version: 4 }, false));
    expect(result.current.value).toBe('another tab');
    expect(result.current.blocked).toBe(false);
  });
});
