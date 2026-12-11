'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { ACTIVE_STATUSES, JOB_SELECT, isPieceJob, jobStep, jobsFilter, type JobRow } from '@/lib/jobs';
import { Orb } from '@/components/Orb';
import { Icon } from '@/components/ui';

const CHEVRON = 'M9 4.5 16.5 12 9 19.5';

const ACTIVE = new Set<string>(ACTIVE_STATUSES);
const POLL_MS = 4000;

/**
 * Dans le dressing, une seule ligne discrète pendant que Kodi prépare des
 * pièces (11/12) : le suivi détaillé (photo, cadres, état de chaque pièce)
 * vit dans l'écran d'ajout. La ligne relit l'état toutes les 4 s, relit le
 * dressing dès qu'une pièce arrive, et disparaît quand tout est rangé.
 */
export function JobsNotice({ initial }: { initial: JobRow[] }) {
  const router = useRouter();
  const [jobs, setJobs] = useState(initial);
  const stored = useRef(new Set(initial.filter((j) => j.garment_id).map((j) => j.id)));
  const working = jobs.filter((j) => ACTIVE.has(j.status));

  useEffect(() => {
    if (!working.length) return;
    const supabase = createClient();
    const timer = setInterval(async () => {
      if (document.visibilityState !== 'visible') return;
      const { data } = await supabase.from('ai_jobs').select(JOB_SELECT).or(jobsFilter()).order('created_at');
      if (!data) return;
      const rows = data as unknown as JobRow[];
      // Une pièce vient d'être rangée : le dressing se relit pour la montrer.
      const arrived = rows.some((r) => r.garment_id && !stored.current.has(r.id));
      rows.forEach((r) => { if (r.garment_id) stored.current.add(r.id); });
      setJobs(rows);
      if (arrived) router.refresh();
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [working.length > 0, router]); // eslint-disable-line react-hooks/exhaustive-deps

  const failed = jobs.filter((j) => j.status === 'failed' && (isPieceJob(j) || !jobs.some((k) => k.parent_id === j.id))).length;

  if (working.length) {
    const pieces = working.filter(isPieceJob).length;
    const text = pieces
      ? `Kodi prépare ${pieces} pièce${pieces > 1 ? 's' : ''}`
      : 'Kodi regarde ta photo';
    return (
      <Link href="/dressing/ajouter#suivi" className="jobs-notice" role="status" aria-live="polite">
        <Orb size={22} step={jobStep(working[0])} />
        <span style={{ flex: 1 }}>{text}</span>
        <span className="jobs-notice-go">Suivre <Icon d={CHEVRON} size={14} /></span>
      </Link>
    );
  }

  if (failed) {
    return (
      <Link href="/dressing/ajouter#suivi" className="jobs-notice" data-tone="quiet">
        <span style={{ flex: 1 }}>
          {failed > 1 ? `${failed} pièces n’ont pas abouti` : 'Une pièce n’a pas abouti'}
        </span>
        <span className="jobs-notice-go">Voir <Icon d={CHEVRON} size={14} /></span>
      </Link>
    );
  }

  return null;
}
