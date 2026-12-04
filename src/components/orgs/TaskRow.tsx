import { Link } from 'react-router-dom';
import { CalendarDays, Repeat } from 'lucide-react';
import type { OrgTask } from '@/data/orgsRepo';
import { formatMinutes } from '@/lib/orgLogic';
import { repeatSummary } from '@/lib/orgRecurrence';
import { PriorityBadge, StatusBadge } from './shared';
import { shortDate } from './format';
import { cn } from '@/lib/utils';
import TaskTimer from './TaskTimer';

/** One task in a list: title, project, due date, status and priority. Links to the task in its project. */
export default function TaskRow({ task, projectName, href, overdue }: { task: OrgTask; projectName?: string; href: string; overdue?: boolean }) {
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-1.5 px-4 py-3">
      <div className="min-w-0 flex-1">
        <Link to={href} className={cn('block truncate text-[14px] font-medium text-slate-900 hover:text-[#5b3a94] dark:text-white dark:hover:text-[#c4a6ee]', task.status === 'done' && 'text-slate-500 line-through dark:text-slate-400')}>
          {task.title}
        </Link>
        {projectName && <p className="truncate text-[12px] text-slate-500 dark:text-slate-400">{projectName}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-2 text-[12px] text-slate-500 dark:text-slate-400">
        {task.dueDate && (
          <span className={cn('inline-flex items-center gap-1', overdue && 'font-semibold text-red-600 dark:text-red-400')}>
            <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
            {overdue ? 'Overdue · ' : ''}{shortDate(task.dueDate)}
          </span>
        )}
        {task.repeat && (
          <span className="inline-flex items-center gap-1" title={repeatSummary(task.repeat)}>
            <Repeat className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{repeatSummary(task.repeat)}</span>
          </span>
        )}
        {task.estimateMinutes > 0 && <span>Est. {formatMinutes(task.estimateMinutes)}</span>}
        <TaskTimer task={task} />
        <PriorityBadge priority={task.priority} />
        <StatusBadge status={task.status} />
      </div>
    </li>
  );
}
