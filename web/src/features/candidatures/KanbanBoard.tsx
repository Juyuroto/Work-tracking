'use client';

import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import Icon from '@/components/ui/Icon';
import LiveRegion from '@/components/ui/LiveRegion';
import Notice from '@/components/ui/Notice';
import { errorMessage } from '@/lib/api/errors';
import type { Application, ApplicationStatus } from '@/lib/api/types';
import { todayInParis } from '@/lib/format';
import { APPLICATION_STATUS_LABELS, APPLICATION_STATUSES } from '@/lib/labels';
import { APPLICATION_STATUS_ICONS } from '@/lib/visual';
import ApplicationCard from './ApplicationCard';
import { useMoveApplication } from './hooks';
import { groupByStatus } from './kanban';
import '@/assets/css/KanbanBoard.css';

interface KanbanBoardProps {
  applications: Application[];
  companyNames: Map<number, string>;
  statusFilter: ApplicationStatus | '';
}

function ScrollList({ labelledBy, children }: { labelledBy: string; children: ReactNode }) {
  const [scrollable, setScrollable] = useState(false);
  const element = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const node = element.current;
    if (!node) return;
    const update = () => setScrollable(node.scrollHeight > node.clientHeight);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(node);
    if (node.firstElementChild) observer.observe(node.firstElementChild);
    return () => observer.disconnect();
  }, []);
  return (
    <div
      ref={element}
      className="kanban-board__scroll"
      tabIndex={scrollable ? 0 : undefined}
      aria-labelledby={scrollable ? labelledBy : undefined}
    >
      {children}
    </div>
  );
}

export default function KanbanBoard({ applications, companyNames, statusFilter }: KanbanBoardProps) {
  const [announcement, setAnnouncement] = useState({ message: '', count: 0 });
  const selects = useRef(new Map<number, HTMLSelectElement>());
  const pendingFocus = useRef<{ id: number; status: ApplicationStatus } | null>(null);
  const move = useMoveApplication({
    onMoved: ({ title, status }) =>
      setAnnouncement((previous) => ({
        message: `« ${title} » déplacée vers ${APPLICATION_STATUS_LABELS[status]}.`,
        count: previous.count + 1,
      })),
    onFailed: ({ id, previous }) => {
      pendingFocus.current = { id, status: previous };
    },
  });
  const today = todayInParis();
  const columns = groupByStatus(applications);
  const visible = APPLICATION_STATUSES.filter((status) => !statusFilter || status === statusFilter);

  useEffect(() => {
    const target = pendingFocus.current;
    if (!target) return;
    const current = applications.find((item) => item.id === target.id);
    if (current?.status !== target.status) return;
    pendingFocus.current = null;
    selects.current.get(target.id)?.focus();
  });

  function handleMove(application: Application, status: ApplicationStatus) {
    if (application.status === status) return;
    pendingFocus.current = { id: application.id, status };
    move.mutate({ id: application.id, title: application.title, status, previous: application.status });
  }

  return (
    <>
      {move.isError && <Notice tone="danger">{errorMessage(move.error)} Le statut a été rétabli.</Notice>}
      <LiveRegion className="sr-only">
        <span key={announcement.count}>{announcement.message}</span>
      </LiveRegion>
      <div className={statusFilter ? 'kanban-board kanban-board--single' : 'kanban-board'}>
        {visible.map((status) => {
          const titleId = `kanban-${status}`;
          return (
            <section
              className={columns[status].length === 0 ? `card card--sunken kanban-board__column kanban-board__column--empty tone-${status}` : `card card--sunken kanban-board__column tone-${status}`}
              key={status}
              aria-labelledby={titleId}
            >
              <header className="kanban-board__header">
                <span className="icon-pill icon-pill--sm">
                  <Icon name={APPLICATION_STATUS_ICONS[status]} size="sm" />
                </span>
                <h2 className="kanban-board__title" id={titleId}>
                  {APPLICATION_STATUS_LABELS[status]}
                </h2>
                <span className="kanban-board__count">
                  <span className="sr-only">Nombre de candidatures : </span>
                  {columns[status].length}
                </span>
              </header>
              {columns[status].length === 0 ? (
                <p className="kanban-board__empty">
                  <Icon name="Inbox" size="sm" />
                  Aucune
                </p>
              ) : (
                <ScrollList labelledBy={titleId}>
                <ul className="kanban-board__cards">
                  {columns[status].map((application) => (
                    <li key={application.id}>
                      <ApplicationCard
                        application={application}
                        companyName={companyNames.get(application.company_id)}
                        today={today}
                        statusRef={(element) => {
                          if (element) selects.current.set(application.id, element);
                          else selects.current.delete(application.id);
                        }}
                        onMove={(next) => handleMove(application, next)}
                      />
                    </li>
                  ))}
                </ul>
                </ScrollList>
              )}
            </section>
          );
        })}
      </div>
    </>
  );
}
