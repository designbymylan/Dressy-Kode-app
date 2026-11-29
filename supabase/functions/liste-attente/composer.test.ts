/** node supabase/functions/liste-attente/composer.test.ts */
import { adresse, bienvenue, origine } from './composer.ts';

let fails = 0;
const check = (label: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) fails++;
  console.log(`${ok ? 'ok  ' : 'FAIL'}  ${label}${ok ? '' : ` : attendu ${JSON.stringify(want)}, obtenu ${JSON.stringify(got)}`}`);
};

check('adresse ordinaire, mise en minuscules', adresse('  Camille.Martin@Exemple.FR '), 'camille.martin@exemple.fr');
check('adresse avec un plus', adresse('a+liste@mail.dresskode.online'), 'a+liste@mail.dresskode.online');
check('sans arobase : refusée', adresse('camille.exemple.fr'), null);
check('sans domaine : refusée', adresse('camille@exemple'), null);
check('espace au milieu : refusée', adresse('cam ille@exemple.fr'), null);
check('chevrons : refusée', adresse('<x>@exemple.fr'), null);
check('pas une chaîne : refusée', adresse(42), null);
check('trop longue : refusée', adresse('a'.repeat(250) + '@exemple.fr'), null);
check('origine connue', origine('hero'), 'hero');
check('origine bizarre : site', origine('<script>'), 'site');
check('origine absente : site', origine(undefined), 'site');

const m = bienvenue({ site: 'https://dresskode.online', desinscrire: 'https://x.supabase.co/functions/v1/liste-attente?desinscrire=abc&x="1"' });
check('sujet', m.subject, 'Tu es sur la liste de Dresskode');
check('lien de désinscription échappé dans le HTML', m.html.includes('desinscrire=abc&amp;x=&quot;1&quot;'), true);
check('lien de désinscription dans le texte', m.text.includes('desinscrire=abc'), true);
check('aucun tiret cadratin', /\u2014/.test(m.html + m.text), false);
check('aucun prénom demandé ni affiché', /\{\{|prénom/i.test(m.html), false);

if (fails) { console.log(`${fails} échec(s)`); process.exit(1); }
console.log('tout passe');
