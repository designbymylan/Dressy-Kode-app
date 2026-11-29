/**
 * Ce que la liste d'attente écrit (29/11) : la vérification de l'adresse et
 * l'e-mail de bienvenue. Module pur, sans réseau, essayé par composer.test.ts.
 */

/** Une adresse plausible : une arobase, un domaine avec un point, rien d'autre de bizarre. */
export function adresse(brute: unknown): string | null {
  if (typeof brute !== 'string') return null;
  const e = brute.trim().toLowerCase();
  if (e.length < 6 || e.length > 254) return null;
  if (!/^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[a-z]{2,}$/.test(e)) return null;
  return e;
}

/** D'où vient l'inscription (« hero », « final »…) : quelques lettres, sinon « site ». */
export function origine(brute: unknown): string {
  return typeof brute === 'string' && /^[a-z0-9-]{1,24}$/.test(brute) ? brute : 'site';
}

const echapper = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** L'e-mail envoyé juste après l'inscription. Aucun prénom : on ne le demande pas. */
export function bienvenue(liens: { site: string; desinscrire: string }): { subject: string; html: string; text: string } {
  const site = echapper(liens.site);
  const out = echapper(liens.desinscrire);
  const subject = 'Tu es sur la liste de Dresskode';
  const text = [
    'Tu es sur la liste.',
    '',
    "Merci pour ton inscription à la liste d'attente de Dresskode. On ouvre l'app iPhone par petits groupes : on t'écrit dès que ta place est prête.",
    '',
    "D'ici là, tu recevras peu d'e-mails : l'ouverture de ta place, et les grandes nouveautés. Jamais de publicité, et ton adresse n'est ni vendue ni partagée.",
    '',
    `Le site : ${liens.site}`,
    `Te désinscrire en un clic : ${liens.desinscrire}`,
  ].join('\n');
  const html = `<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${subject}</title></head>
<body style="margin:0;padding:0;background:#f3f3f3;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;color:#000">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f3f3;padding:32px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:28px;padding:36px 32px">
<tr><td style="font-size:13px;letter-spacing:.3em;text-transform:uppercase;padding-bottom:28px">
<span style="display:inline-block;width:14px;height:14px;border-radius:7px;background:#b9adff;background:radial-gradient(circle at 32% 28%,#b9adff,#9fd0ff 85%);vertical-align:-2px;margin-right:8px"></span>Dresskode</td></tr>
<tr><td style="font-size:30px;line-height:1.1;font-weight:300;letter-spacing:-.02em;padding-bottom:18px">Tu es sur la liste.</td></tr>
<tr><td style="font-size:16px;line-height:1.6;color:#5e5e5e;padding-bottom:16px">Merci pour ton inscription à la liste d'attente de Dresskode. On ouvre l'app iPhone par petits groupes&nbsp;: on t'écrit dès que ta place est prête.</td></tr>
<tr><td style="font-size:16px;line-height:1.6;color:#5e5e5e;padding-bottom:28px">D'ici là, tu recevras peu d'e-mails&nbsp;: l'ouverture de ta place, et les grandes nouveautés. Jamais de publicité, et ton adresse n'est ni vendue ni partagée.</td></tr>
<tr><td style="padding-bottom:32px"><a href="${site}" style="display:inline-block;background:#c4dae8;color:#000;text-decoration:none;font-weight:600;font-size:15px;padding:14px 24px;border-radius:999px">Revoir Dresskode</a></td></tr>
<tr><td style="border-top:1px solid #e9e9e9;padding-top:18px;font-size:12px;line-height:1.5;color:#5e5e5e">Porte mieux ce que tu as.<br>Tu ne veux plus recevoir nos e-mails&nbsp;? <a href="${out}" style="color:#5e5e5e">Te désinscrire en un clic</a>.</td></tr>
</table></td></tr></table></body></html>`;
  return { subject, html, text };
}
