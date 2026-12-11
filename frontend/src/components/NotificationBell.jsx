import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, Briefcase, Check, CheckCheck, ExternalLink } from 'lucide-react';
import { useNotifications } from '../context/NotificationContext.jsx';
import { formatDisplayDate, isSafeHttpUrl } from '../utils/formatters.js';

export const NotificationBell = () => {
  const { unreadCount, latestNotifications, markOneRead, markAllRead } =
    useNotifications();
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label="Notifications"
        className="relative p-2 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition cursor-pointer"
      >
        <Bell className="w-5 h-5" />
        {unreadCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-indigo-600 text-white text-[10px] font-bold flex items-center justify-center">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden z-50">
          <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold text-slate-900">
                Notifications
              </span>
              {unreadCount > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-xs font-semibold">
                  {unreadCount} new
                </span>
              )}
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => markAllRead()}
                className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-800 cursor-pointer"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span>Mark all read</span>
              </button>
            )}
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
            {latestNotifications.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                No notifications yet. Enable automated monitoring on a company to receive job alerts.
              </div>
            ) : (
              latestNotifications.map((item) => (
                <div
                  key={item.id}
                  className={`p-3.5 space-y-1.5 ${
                    item.isRead ? 'bg-white' : 'bg-indigo-50/40'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-semibold text-slate-900">
                      {item.title}
                    </p>
                    {!item.isRead && (
                      <button
                        type="button"
                        onClick={() => markOneRead(item.id)}
                        title="Mark as read"
                        className="text-indigo-600 hover:text-indigo-800 shrink-0 cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <p className="text-xs text-slate-600">{item.message}</p>
                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <span className="text-[11px] text-slate-400">
                      {formatDisplayDate(item.createdAt)}
                    </span>
                    <div className="flex items-center gap-3">
                      {(item.jobId || item.companyId) && (
                        <Link
                          to={
                            item.jobId
                              ? `/jobs?jobId=${item.jobId}`
                              : `/jobs?companyId=${item.companyId}`
                          }
                          onClick={() => {
                            setOpen(false);
                            if (!item.isRead) markOneRead(item.id);
                          }}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-700 hover:text-indigo-700"
                        >
                          <Briefcase className="w-3 h-3" />
                          <span>Job Details</span>
                        </Link>
                      )}
                      {isSafeHttpUrl(item.jobUrl) && (
                        <a
                          href={item.jobUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => {
                            if (!item.isRead) markOneRead(item.id);
                          }}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 hover:text-indigo-800"
                        >
                          <span>Original URL</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-100 text-center">
            <Link
              to="/notifications"
              onClick={() => setOpen(false)}
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-800"
            >
              View full notification history
            </Link>
          </div>
        </div>
      )}
    </div>
  );
};
