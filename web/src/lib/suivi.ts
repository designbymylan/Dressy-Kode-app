import type { createClient } from '@/lib/supabase/server';
import { JOB_SELECT, jobsFilter, type JobRow } from '@/lib/jobs';
import { signAll } from '@/lib/garments';
import type { JobView } from '@/components/JobList';

type Supabase = Awaited<ReturnType<typeof createClient>>;

/**
 * Le suivi des photos confiées à Kodi (11/12) : il vit dans l'écran d'ajout,
 * plus dans le dressing. Les tâches en cours, en échec récent ou rangées
 * depuis peu, avec la photo d'origine et la pièce détourée une fois rangée.
 */
export async function loadJobViews(supabase: Supabase): Promise<JobView[]> {
  const { data } = await supabase.from('ai_jobs').select(JOB_SELECT).or(jobsFilter()).order('created_at');
  const jobs = (data ?? []) as unknown as JobRow[];
  if (!jobs.length) return [];

  const sources = await signAll(supabase, 'uploads', [...new Set(jobs.map((j) => j.source_paths[0]).filter(Boolean))]);
  const doneIds = jobs.filter((j) => j.status === 'done' && j.garment_id).map((j) => j.garment_id!);
  const { data: doneGarments } = doneIds.length
    ? await supabase.from('garments').select('id, thumb_path, image_path').in('id', doneIds)
    : { data: [] as { id: string; thumb_path: string | null; image_path: string | null }[] };
  const thumbOf = new Map((doneGarments ?? []).map((g) => [g.id, g.thumb_path ?? g.image_path]));
  const cutouts = await signAll(supabase, 'garments', [...thumbOf.values()].filter(Boolean) as string[]);

  return jobs.map((j) => ({
    ...j,
    photo: sources.get(j.source_paths[0]) ?? null,
    cutout: j.garment_id ? cutouts.get(thumbOf.get(j.garment_id) ?? '') ?? null : null,
  }));
}
