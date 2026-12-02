import React, { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Bell, BellOff, CheckCheck } from 'lucide-react';
import { apiClient, getStoredToken } from '@/lib/api';
import { useRouter } from '@/context/RouterContext';
import { Button, Modal, cx } from '@/components/ui';

/**
 * Super admin bell: new school applications, subscription payments and flagged
 * fee payments. Live over the API's socket; the Modal is a bottom drawer on phones.
 */

interface Item {
  id: string;
  kind: string;
  title: string;
  body: string;
  link: string | null;
  readAt: string | null;
  createdAt: string;
}

type IoFn = (url: string, opts: Record<string, unknown>) => { on: (e: string, cb: (d: any) => void) => void; disconnect: () => void };
const apiOrigin = () => {
  try {
    return new URL(String(apiClient.defaults.baseURL)).origin;
  } catch {
    return window.location.origin;
  }
};
let loading: Promise<IoFn | null> | null = null;
const loadIo = (): Promise<IoFn | null> => {
  const w = window as unknown as { io?: IoFn };
  if (w.io) return Promise.resolve(w.io);
  if (!loading) {
    loading = new Promise((resolve) => {
      const s = document.createElement('script');
      s.src = `${apiOrigin()}/socket.io/socket.io.min.js`;
      s.async = true;
      s.onload = () => resolve(w.io ?? null);
      s.onerror = () => {
        loading = null;
        resolve(null);
      };
      document.head.appendChild(s);
    });
  }
  return loading;
};

const ago = (iso: string) => {
  const s = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
};

export const NotificationBell: React.FC = () => {
  const { navigate } = useRouter();
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const [items, setItems] = useState<Item[] | null>(null);
  const openRef = useRef(open);
  openRef.current = open;

  const loadCount = useCallback(async () => {
    try {
      setUnread((await apiClient.get('/notifications/unread')).data.data.unread);
    } catch {
      /* signed out or offline */
    }
  }, []);
  const loadList = useCallback(async () => {
    const d = (await apiClient.get('/notifications')).data.data as { unread: number; items: Item[] };
    setItems(d.items);
    setUnread(d.unread);
  }, []);

  useEffect(() => {
    void loadCount();
    const t = window.setInterval(() => void loadCount(), 120_000);
    const token = getStoredToken();
    let socket: ReturnType<IoFn> | null = null;
    let cancelled = false;
    if (token) {
      void loadIo().then((io) => {
        if (!io || cancelled) return;
        socket = io(apiOrigin(), { auth: { accessToken: token }, transports: ['websocket', 'polling'] });
        socket.on('notification', (n: { title: string; body: string }) => {
          toast.info(n.title, { description: n.body });
          void loadCount();
          if (openRef.current) void loadList();
        });
      });
    }
    return () => {
      cancelled = true;
      window.clearInterval(t);
      socket?.disconnect();
    };
  }, [loadCount, loadList]);

  useEffect(() => {
    if (open) void loadList();
  }, [open, loadList]);

  const openItem = async (n: Item) => {
    if (!n.readAt) {
      await apiClient.post(`/notifications/${n.id}/read`).catch(() => undefined);
      void loadCount();
    }
    if (n.link) {
      setOpen(false);
      navigate(n.link);
    } else {
      void loadList();
    }
  };

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="relative rounded-full p-2 text-slate-500 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800" aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'}>
        <Bell className="size-5" />
        {unread > 0 && <span className="absolute -right-0.5 -top-0.5 min-w-[18px] rounded-full bg-red-600 px-1 text-center text-[10px] font-bold leading-[18px] text-white">{unread > 99 ? '99+' : unread}</span>}
      </button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Notifications"
        description={unread ? `${unread} unread` : 'You’re all caught up'}
        size="sm"
        footer={
          unread > 0 ? (
            <Button
              variant="secondary"
              onClick={async () => {
                await apiClient.post('/notifications/read-all');
                void loadList();
              }}
            >
              <CheckCheck className="size-4" /> Mark all read
            </Button>
          ) : undefined
        }
      >
        {!items ? (
          <div className="h-40 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />
        ) : !items.length ? (
          <div className="flex flex-col items-center gap-2 py-10 text-sm text-slate-500">
            <BellOff className="size-8" /> No notifications yet.
          </div>
        ) : (
          <ul className="-mx-5 divide-y divide-slate-100 dark:divide-slate-800">
            {items.map((n) => (
              <li key={n.id}>
                <button type="button" onClick={() => void openItem(n)} className={cx('flex w-full gap-3 px-5 py-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50', !n.readAt && 'bg-brand-50/50 dark:bg-slate-800/30')}>
                  <span className={cx('mt-1.5 size-2 shrink-0 rounded-full', n.readAt ? 'bg-transparent' : 'bg-brand-600')} />
                  <span className="min-w-0 flex-1">
                    <span className={cx('block text-sm', !n.readAt && 'font-semibold')}>{n.title}</span>
                    <span className="mt-0.5 line-clamp-3 block text-xs text-slate-500">{n.body}</span>
                    <span className="mt-1 block text-[11px] text-slate-400">{ago(n.createdAt)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Modal>
    </>
  );
};
