import { useEffect, useRef, useState, type ChangeEvent, type KeyboardEvent } from 'react';
import { ArrowLeft, FileText, Paperclip, Pencil, Send, Settings, SmilePlus, Trash2, X } from 'lucide-react';
import { btnPrimary, btnSecondary } from '@/components/app/kit';
import { toast } from '@/hooks/use-toast';
import { useDataContext } from '@/hooks/useOrgs';
import { useFileUrl, useRoomMessages, useRoomPeople } from '@/hooks/useChat';
import * as chat from '@/data/orgsChat';
import type { ChatFile, ChatMessage, Room } from '@/data/orgsChat';
import { CHAT_FILE_TYPES, chatFileProblem, MESSAGE_FILES_MAX, REACTIONS, reactionChange, reactionCounts, ROOM_KIND_LABEL } from '@/lib/orgChat';
import { formatFileSize } from '@/lib/orgFiles';
import { cn } from '@/lib/utils';
import { storage } from '@/lib/firebase';
import { useOrg } from './orgContext';
import { Avatar, Failed, LoadingRows } from './shared';
import { dateTime, friendly } from './format';
import './chat.css';

const PAGE = 50;
/** Emoji the composer inserts into the message text. Reactions use the shorter REACTIONS list. */
const COMPOSER_EMOJI = ['😀', '😂', '😊', '😍', '🤔', '👍', '👏', '🙏', '🎉', '🔥', '✅', '❤️', '😮', '😢', '👀', '🚀', '💡', '🙌'];

const dayOf = (iso: string) => (iso ? new Date(iso).toDateString() : '');
const dayLabel = (iso: string) => new Date(iso).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });

/** One room: its messages, the composer, and each message's reactions, edits and deletion. */
export default function RoomView({ room, onBack, onSettings }: { room: Room; onBack: () => void; onSettings: () => void }) {
  const { orgId, uid, memberName } = useOrg();
  const c = useDataContext();
  const [limit, setLimit] = useState(PAGE);
  const messages = useRoomMessages(orgId, room.id, limit);
  const people = useRoomPeople(orgId, room.id);
  const [text, setText] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [sending, setSending] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const composer = useRef<HTMLTextAreaElement>(null);
  const end = useRef<HTMLDivElement>(null);
  const list = messages.data;
  const newestId = list[list.length - 1]?.id ?? '';

  useEffect(() => {
    end.current?.scrollIntoView?.({ block: 'end' });
  }, [newestId]);

  const nameOf = (id: string) => people.data.find((p) => p.uid === id)?.displayName ?? memberName(id);

  const send = async () => {
    if (!c || sending) return;
    setSending(true);
    try {
      await chat.sendMessage(c, storage, orgId, room.id, { body: text, files });
      setText('');
      setFiles([]);
      setEmojiOpen(false);
    } catch (e) {
      toast({ title: 'Not sent', description: friendly(e), variant: 'destructive' });
    } finally {
      setSending(false);
    }
  };

  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void send();
    }
  };

  const insertEmoji = (emoji: string) => {
    const el = composer.current;
    const start = el?.selectionStart ?? text.length;
    const stop = el?.selectionEnd ?? text.length;
    setText(text.slice(0, start) + emoji + text.slice(stop));
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(start + emoji.length, start + emoji.length);
    });
  };

  const pickFiles = (e: ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files ?? []);
    e.target.value = '';
    const ok: File[] = [];
    for (const f of picked) {
      const problem = chatFileProblem(f);
      if (problem) toast({ title: `${f.name} not attached`, description: problem, variant: 'destructive' });
      else ok.push(f);
    }
    if (files.length + ok.length > MESSAGE_FILES_MAX) {
      toast({ title: 'Too many files', description: `Attach ${MESSAGE_FILES_MAX} files at most.`, variant: 'destructive' });
    }
    setFiles((cur) => [...cur, ...ok].slice(0, MESSAGE_FILES_MAX));
  };

  const react = (m: ChatMessage, emoji: string) => {
    if (!c) return;
    chat.setReaction(c, orgId, room.id, m.id, reactionChange(m.reactions[uid], emoji)).catch((e) =>
      toast({ title: 'Reaction not saved', description: friendly(e), variant: 'destructive' }),
    );
  };

  const saveEdit = async () => {
    if (!c || !editing) return;
    try {
      await chat.editMessage(c, orgId, room.id, editing.id, editing.text);
      setEditing(null);
    } catch (e) {
      toast({ title: 'Not saved', description: friendly(e), variant: 'destructive' });
    }
  };

  const remove = async (m: ChatMessage) => {
    if (!c || !window.confirm('Delete this message? Its text and files are hidden for everyone.')) return;
    try {
      await chat.deleteMessage(c, orgId, room.id, m.id);
    } catch (e) {
      toast({ title: 'Not deleted', description: friendly(e), variant: 'destructive' });
    }
  };

  const memberCount = people.data.length;

  return (
    <div className="flex h-[calc(100vh-14rem)] min-h-[28rem] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-white/10 dark:bg-[#0f0f16]">
      <header className="flex items-center gap-3 border-b border-slate-200 px-4 py-3 dark:border-white/10">
        <button type="button" onClick={onBack} aria-label="Back to rooms" className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 md:hidden dark:hover:bg-white/10">
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-[15px] font-semibold text-slate-900 dark:text-white">{room.name}</h2>
          <p className="text-[12px] text-slate-500 dark:text-slate-400">
            {ROOM_KIND_LABEL[room.kind]} · {memberCount} {memberCount === 1 ? 'person' : 'people'}
          </p>
        </div>
        <button type="button" onClick={onSettings} aria-label="Room settings" className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-white/10">
          <Settings className="h-5 w-5" />
        </button>
      </header>

      <div className="flex-1 space-y-1 overflow-y-auto px-4 py-3">
        {messages.loading && <LoadingRows rows={3} />}
        {messages.error && <Failed error={messages.error} />}
        {!messages.loading && !messages.error && list.length >= limit && (
          <div className="flex justify-center pb-2">
            <button type="button" className={btnSecondary} onClick={() => setLimit((n) => n + PAGE)}>Load earlier messages</button>
          </div>
        )}
        {!messages.loading && !messages.error && list.length === 0 && (
          <p className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">No messages yet. Say hello.</p>
        )}
        {list.map((m, i) => {
          const newDay = m.createdAt && (i === 0 || dayOf(list[i - 1].createdAt) !== dayOf(m.createdAt));
          return (
            <div key={m.id}>
              {newDay && (
                <div className="my-3 flex items-center gap-3 text-[11px] font-medium text-slate-400">
                  <span className="h-px flex-1 bg-slate-200 dark:bg-white/10" />
                  {dayLabel(m.createdAt)}
                  <span className="h-px flex-1 bg-slate-200 dark:bg-white/10" />
                </div>
              )}
              <MessageRow
                m={m}
                mine={m.authorId === uid}
                name={nameOf(m.authorId)}
                uid={uid}
                isEditing={editing?.id === m.id}
                draft={editing?.id === m.id ? editing.text : ''}
                onDraft={(t) => setEditing((cur) => (cur ? { ...cur, text: t } : cur))}
                onStartEdit={() => setEditing({ id: m.id, text: m.body })}
                onSaveEdit={saveEdit}
                onCancelEdit={() => setEditing(null)}
                onReact={(emoji) => react(m, emoji)}
                onDelete={() => remove(m)}
              />
            </div>
          );
        })}
        <div ref={end} />
      </div>

      <div className="border-t border-slate-200 p-3 dark:border-white/10">
        {files.length > 0 && (
          <ul className="mb-2 flex flex-wrap gap-2" aria-label="Files to send">
            {files.map((f, i) => (
              <li key={`${f.name}-${i}`} className="flex items-center gap-1.5 rounded-lg bg-slate-100 py-1 pl-2.5 pr-1 text-[12px] text-slate-700 dark:bg-white/10 dark:text-slate-200">
                <Paperclip className="h-3.5 w-3.5" />
                <span className="max-w-[12rem] truncate">{f.name}</span>
                <span className="text-slate-400">{formatFileSize(f.size)}</span>
                <button type="button" aria-label={`Remove ${f.name}`} onClick={() => setFiles((cur) => cur.filter((_, j) => j !== i))} className="rounded p-0.5 hover:bg-slate-200 dark:hover:bg-white/10">
                  <X className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>
        )}
        {emojiOpen && (
          <div role="group" aria-label="Emoji" className="mb-2 flex flex-wrap gap-1 rounded-xl border border-slate-200 bg-white p-2 dark:border-white/10 dark:bg-[#15151f]">
            {COMPOSER_EMOJI.map((emoji) => (
              <button key={emoji} type="button" onClick={() => insertEmoji(emoji)} aria-label={`Insert ${emoji}`} className="rounded-md px-1.5 py-0.5 text-lg hover:bg-slate-100 dark:hover:bg-white/10">
                {emoji}
              </button>
            ))}
          </div>
        )}
        <div className="flex items-end gap-2">
          <button type="button" onClick={() => setEmojiOpen((v) => !v)} aria-label="Emoji" aria-expanded={emojiOpen} className="mb-1 rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-white/10">
            <SmilePlus className="h-5 w-5" />
          </button>
          <button type="button" onClick={() => fileInput.current?.click()} aria-label="Attach a file" disabled={files.length >= MESSAGE_FILES_MAX} className="mb-1 rounded-lg p-2 text-slate-500 hover:bg-slate-100 disabled:opacity-40 dark:hover:bg-white/10">
            <Paperclip className="h-5 w-5" />
          </button>
          <input
            ref={fileInput}
            type="file"
            multiple
            accept={Object.keys(CHAT_FILE_TYPES).join(',')}
            className="hidden"
            onChange={pickFiles}
          />
          <textarea
            ref={composer}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={onKey}
            rows={1}
            maxLength={4000}
            placeholder={`Message ${room.name}`}
            aria-label="Message"
            className="max-h-40 min-h-[2.5rem] flex-1 resize-none rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#7a54b8] focus:ring-2 focus:ring-[#7a54b8]/20 dark:border-white/15 dark:bg-[#0f0f16] dark:text-slate-100"
          />
          <button
            type="button"
            onClick={() => void send()}
            disabled={sending || (!text.trim() && files.length === 0)}
            aria-label="Send"
            className={cn(btnPrimary, 'mb-0.5 h-10 px-3')}
          >
            <Send className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

function MessageRow(props: {
  m: ChatMessage;
  mine: boolean;
  name: string;
  uid: string;
  isEditing: boolean;
  draft: string;
  onDraft: (t: string) => void;
  onStartEdit: () => void;
  onSaveEdit: () => void;
  onCancelEdit: () => void;
  onReact: (emoji: string) => void;
  onDelete: () => void;
}) {
  const { m, mine, name } = props;
  const time = dateTime(m.createdAt);

  return (
    <article className={cn('group flex gap-3 rounded-xl px-2 py-2', mine && 'bg-[#7a54b8]/5 dark:bg-[#7a54b8]/10')}>
      <Avatar name={name} />
      <div className="min-w-0 flex-1">
        <p className="text-[12px] text-slate-500 dark:text-slate-400">
          <span className="font-semibold text-slate-800 dark:text-slate-100">{name}</span> · {time}
          {m.editedAt && <span className="ml-1 italic">(edited)</span>}
        </p>

        {m.deleted ? (
          <p className="text-sm italic text-slate-400">This message was deleted.</p>
        ) : props.isEditing ? (
          <div className="mt-1 space-y-2">
            <textarea
              value={props.draft}
              onChange={(e) => props.onDraft(e.target.value)}
              rows={2}
              maxLength={4000}
              aria-label="Edit message"
              className="w-full resize-none rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-white/15 dark:bg-[#0f0f16]"
            />
            <div className="flex gap-2">
              <button type="button" className={btnPrimary} onClick={props.onSaveEdit} disabled={!props.draft.trim()}>Save</button>
              <button type="button" className={btnSecondary} onClick={props.onCancelEdit}>Cancel</button>
            </div>
          </div>
        ) : (
          <>
            {m.body && <p className="mt-0.5 whitespace-pre-wrap break-words text-sm text-slate-800 dark:text-slate-200">{m.body}</p>}
            {m.files.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-2">
                {m.files.map((f) => <FileItem key={f.path} file={f} />)}
              </div>
            )}
            <ReactionRow reactions={m.reactions} uid={props.uid} onReact={props.onReact} />
          </>
        )}
      </div>

      {mine && !m.deleted && !props.isEditing && (
        <div className="flex shrink-0 gap-1 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100">
          <button type="button" onClick={props.onStartEdit} aria-label="Edit message" className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/10">
            <Pencil className="h-3.5 w-3.5" />
          </button>
          <button type="button" onClick={props.onDelete} aria-label="Delete message" className="rounded-md p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/10">
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </article>
  );
}

/** Reactions on a message: the counts, a chip to take yours back, and a picker to choose another. */
function ReactionRow({ reactions, uid, onReact }: { reactions: Record<string, string>; uid: string; onReact: (emoji: string) => void }) {
  const counts = reactionCounts(reactions, uid);
  const [picking, setPicking] = useState(false);
  const [popping, setPopping] = useState<string[]>([]);
  const seen = useRef<Map<string, number> | null>(null);
  const signature = counts.map((c) => `${c.emoji}${c.count}`).join('|');

  // A reaction that rose animates once. The first render does not, so a room opened with reactions stays still.
  useEffect(() => {
    const now = new Map(counts.map((c) => [c.emoji, c.count] as const));
    const before = seen.current;
    seen.current = now;
    if (!before) return;
    const rose = counts.filter((c) => (before.get(c.emoji) ?? 0) < c.count).map((c) => c.emoji);
    if (rose.length === 0) return;
    setPopping(rose);
    const t = window.setTimeout(() => setPopping([]), 320);
    return () => window.clearTimeout(t);
    // The counts are summarised by `signature`, which is what changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);

  return (
    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
      {counts.map((c) => (
        <button
          key={c.emoji}
          type="button"
          onClick={() => onReact(c.emoji)}
          aria-label={`${c.emoji} ${c.count}${c.mine ? ', your reaction. Select to remove it' : ''}`}
          aria-pressed={c.mine}
          className={cn(
            'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[12px] transition-colors',
            c.mine
              ? 'border-[#7a54b8]/50 bg-[#7a54b8]/10 text-[#5b3a94] dark:text-[#c4a6ee]'
              : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 dark:border-white/10 dark:bg-white/5 dark:text-slate-300',
            popping.includes(c.emoji) && 'chat-reaction-pop',
          )}
        >
          <span aria-hidden="true">{c.emoji}</span>
          <span className="tabular-nums">{c.count}</span>
        </button>
      ))}
      <button
        type="button"
        onClick={() => setPicking((v) => !v)}
        aria-label="Add a reaction"
        aria-expanded={picking}
        className="rounded-full p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-white/10"
      >
        <SmilePlus className="h-4 w-4" />
      </button>
      {picking && (
        <div role="group" aria-label="Reactions" className="flex gap-1 rounded-full border border-slate-200 bg-white p-1 shadow-sm dark:border-white/10 dark:bg-[#15151f]">
          {REACTIONS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              aria-label={`React with ${emoji}`}
              onClick={() => {
                onReact(emoji);
                setPicking(false);
              }}
              className="rounded-full px-1.5 py-0.5 text-base hover:bg-slate-100 dark:hover:bg-white/10"
            >
              {emoji}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** A file in a message. Images show inline; anything else is a link. Storage decides whether the person may open it. */
function FileItem({ file }: { file: ChatFile }) {
  const { url, failed } = useFileUrl(file.path);
  if (failed) {
    return <span className="rounded-lg border border-dashed border-slate-300 px-3 py-2 text-[12px] text-slate-400 dark:border-white/15">{file.name} (unavailable)</span>;
  }
  if (file.contentType.startsWith('image/')) {
    if (!url) return <div className="h-24 w-40 animate-pulse rounded-lg bg-slate-100 dark:bg-white/10" aria-label={`Loading ${file.name}`} />;
    return (
      <a href={url} target="_blank" rel="noopener noreferrer" className="block">
        <img src={url} alt={file.name} loading="lazy" className="max-h-64 max-w-full rounded-lg border border-slate-200 object-contain dark:border-white/10" />
      </a>
    );
  }
  return (
    <a
      href={url ?? undefined}
      target="_blank"
      rel="noopener noreferrer"
      aria-disabled={!url}
      className="inline-flex max-w-full items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-[13px] text-slate-700 hover:border-[#7a54b8]/40 dark:border-white/10 dark:bg-white/5 dark:text-slate-200"
    >
      <FileText className="h-4 w-4 shrink-0 text-slate-400" />
      <span className="truncate">{file.name}</span>
      <span className="shrink-0 text-[11px] text-slate-400">{formatFileSize(file.size)}</span>
    </a>
  );
}
