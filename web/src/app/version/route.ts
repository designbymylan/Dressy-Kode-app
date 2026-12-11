// Version servie par la production (le commit déployé par Vercel).
// `MiseAJourWeb` la compare à celle de la page ouverte : si elles diffèrent,
// la page se recharge et chaque compte voit la nouvelle version (11/12).
export const dynamic = 'force-dynamic';

export function GET() {
  return Response.json(
    { version: process.env.VERCEL_GIT_COMMIT_SHA ?? 'local' },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
