import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

// /apercu (planche du design) ne répond que si DRESSY_APERCU=1 : la page renvoie 404 sinon.
// /confidentialite et /conditions se lisent sans compte : avant l'inscription (RGPD, code de la consommation) et par les stores.
const PUBLIC_PATHS = ['/bienvenue', '/connexion', '/inscription', '/auth', '/mot-de-passe', '/apercu', '/confidentialite', '/conditions'];

/**
 * Rafraîchit la session à chaque navigation et garde les routes privées.
 * Il vit dans src/ (07/11) : à la racine de web/, à côté d'un dossier src/,
 * Next.js l'ignorait, et il n'a jamais tourné avant cette date.
 * Sans ce passage, un jeton expiré ne serait renouvelé qu'au prochain appel
 * client et les Server Components verraient une session morte.
 */
export async function middleware(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (list) => {
          for (const { name, value } of list) request.cookies.set(name, value);
          response = NextResponse.next({ request });
          for (const { name, value, options } of list) response.cookies.set(name, value, options);
        },
      },
    },
  );

  // getUser() et non getSession() : seul getUser() revalide le jeton auprès
  // du serveur Auth. getSession() se contente de lire le cookie.
  const { data: { user } } = await supabase.auth.getUser();

  const { pathname } = request.nextUrl;
  const isPublic = PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(p + '/'));

  if (!user && !isPublic) {
    const url = request.nextUrl.clone();
    url.pathname = '/connexion';
    url.search = '';
    // La page demandée (et sa requête) : la connexion y ramène.
    if (pathname !== '/' && pathname !== '/accueil') url.searchParams.set('suite', pathname + request.nextUrl.search);
    return NextResponse.redirect(url);
  }

  if (user && (pathname === '/bienvenue' || pathname === '/connexion' || pathname === '/inscription')) {
    const url = request.nextUrl.clone();
    url.pathname = '/accueil';
    url.search = '';
    return NextResponse.redirect(url);
  }

  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|version$|fonts/|icons/|.*\\.(?:svg|png|jpg|jpeg|webp|woff2?)$).*)'],
};
