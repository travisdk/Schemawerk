// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useEffect } from 'react';
import { useEditor } from './context';

/** Beskeder nederst på skærmen (forsvinder af sig selv, eller ved klik). */
export function Notices() {
  const notices = useEditor((s) => s.notices);
  return (
    <div className="dmx-notices" role="status" aria-live="polite">
      {notices.map((n) => (
        <NoticeView key={n.id} id={n.id} kind={n.kind} message={n.message} />
      ))}
    </div>
  );
}

function NoticeView({
  id,
  kind,
  message,
}: {
  id: number;
  kind: 'info' | 'error';
  message: string;
}) {
  const dismiss = useEditor((s) => s.dismissNotice);
  useEffect(() => {
    const timer = setTimeout(() => dismiss(id), kind === 'error' ? 8000 : 3500);
    return () => clearTimeout(timer);
  }, [dismiss, id, kind]);
  return (
    <div className={`dmx-notice dmx-notice-${kind}`} onClick={() => dismiss(id)}>
      {message}
    </div>
  );
}
