'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { askKode, planTomorrow, resetKode, serveVariante } from '@/app/actions';
import { VARIANTE_LIBELLES, suitesDe } from '@/lib/kodi-suites';
import type { KodeMessage, KodeUsage } from '@/lib/kode';
import { OutfitCard } from '@/components/OutfitCard';
import { ErrorNote, buttonPrimary, buttonQuiet } from '@/components/ui';
import { KodeThinking } from '@/components/KodeThinking';
import { TabHeader } from '@/components/TabHeader';
import { Icon } from '@/components/icons';
import { THINKING } from '@/lib/thinking';
import { BOUTIQUE } from '@/lib/credits';

const SUGGESTIONS = [
  "Qu'est-ce que je mets demain ?",
  'Une tenue pour le travail',
  'Quelque chose pour ce soir',
  "Je n'ai rien à me mettre",
];

const bubble = {
  maxWidth: '84%', borderRadius: 22, padding: '12px 16px', fontSize: 15, lineHeight: 1.45, whiteSpace: 'pre-wrap',
} as const;

export function KodeChat({
  name,
  initial,
  usage: initialUsage,
  plannedTomorrow,
  pieces,
  ask = '',
}: {
  name: string | null;
  initial: KodeMessage[];
  usage: KodeUsage;
  plannedTomorrow: string | null;
  pieces: number;
  /** Une question passée dans l'adresse (`/kodi?q=`) : elle part dès l'ouverture, une seule fois. */
  ask?: string;
}) {
  const [messages, setMessages] = useState(initial);
  // Les réponses déjà là à l'ouverture se relisent ; seules les nouvelles tenues s'assemblent.
  const [known] = useState(() => new Set(initial.map((m) => m.id)));
  const [usage, setUsage] = useState(initialUsage);
  const [planned, setPlanned] = useState(plannedTomorrow);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const end = useRef<HTMLDivElement>(null);

  const unlimited = usage.quota === null;
  const left = unlimited ? Infinity : Math.max(0, usage.quota! - usage.used);
  const tooFew = pieces < 2;
  // Crédits unifiés (09/12) : les questions du mois utilisées, chaque question prend 1 crédit.
  // `null` = sans limite ; inconnu (base pas encore prête) = aucun, comme avant.
  const credits = usage.credits === undefined ? 0 : usage.credits;
  const parCredit = !unlimited && left === 0;
  const plusRien = parCredit && credits !== null && credits <= 0;
  // Kodi vient de poser une question : y répondre ne compte pas (13/11), même sans question restante.
  const last = messages.at(-1);
  const gratuite = last?.author === 'kode' && !!last.question;
  const closed = tooFew || (plusRien && !gratuite);
  // La ligne factuelle sous le champ : questions du mois utilisées, il reste des crédits.
  const ligneCredits = parCredit && !gratuite && !closed && typeof credits === 'number';

  // La dernière bulle reste visible au-dessus du champ de saisie.
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end', behavior: messages.length > initial.length ? 'smooth' : 'auto' });
  }, [messages.length, busy, initial.length]);

  function grow() {
    const el = input.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(120, el.scrollHeight)}px`;
  }

  async function send(question: string) {
    const q = question.trim();
    if (!q || busy || closed) return;
    setError(null);
    setBusy(true);
    setText('');
    requestAnimationFrame(grow);

    const temp: KodeMessage = { id: `envoi-${Date.now()}`, author: 'user', body: q, outfit: null };
    setMessages((m) => [...m, temp]);

    const res = await askKode(q).catch(() => ({
      error: 'La question n’est pas partie. Vérifie ta connexion et réessaie.',
      code: null,
    }));
    if ('error' in res) {
      // La question n'est pas perdue : elle revient dans le champ.
      setMessages((m) => m.filter((x) => x.id !== temp.id));
      setText(q);
      setError(res.error);
      if (res.code === 'quota') setUsage((u) => ({ ...u, used: u.quota ?? u.used, credits: 0 }));
    } else {
      setMessages((m) => [...m.filter((x) => x.id !== temp.id), ...res.messages]);
      setUsage(res.usage);
    }
    setBusy(false);
  }

  // La question de l'accueil part toute seule ; si Kodi ne peut pas répondre (quota, dressing trop petit), elle attend dans le champ.
  const sentAsk = useRef(false);
  useEffect(() => {
    if (!ask || sentAsk.current) return;
    sentAsk.current = true;
    window.history.replaceState(null, '', '/kodi');
    if (closed) setText(ask);
    else void send(ask);
    // Une seule fois, à l'ouverture.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function submit(e: FormEvent) {
    e.preventDefault();
    send(text);
  }

  function onKey(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      send(text);
    }
  }

  /** La variante déjà prête : sa puce devient la question, la tenue arrive sans appel au modèle, rien n'est décompté. */
  async function variante(m: KodeMessage) {
    if (busy || !m.variante || m.variante.servie) return;
    setError(null);
    setBusy(true);
    const temp: KodeMessage = { id: `envoi-${Date.now()}`, author: 'user', body: VARIANTE_LIBELLES[m.variante.direction] ?? 'Une variante', outfit: null };
    setMessages((xs) => [...xs.map((x) => (x.id === m.id && x.variante ? { ...x, variante: { ...x.variante, servie: true } } : x)), temp]);
    const res = await serveVariante(m.id).catch(() => ({ error: 'La variante n’est pas arrivée. Vérifie ta connexion et réessaie.', code: null }));
    if ('error' in res) {
      setMessages((xs) => xs.filter((x) => x.id !== temp.id).map((x) => (x.id === m.id && x.variante ? { ...x, variante: { ...x.variante, servie: false } } : x)));
      setError(res.error);
    } else {
      setMessages((xs) => [...xs.filter((x) => x.id !== temp.id), ...res.messages]);
      setUsage(res.usage);
    }
    setBusy(false);
  }

  async function reset() {
    if (busy) return;
    const res = await resetKode();
    if (res?.error) setError(res.error);
    else {
      setMessages([]);
      setError(null);
    }
  }

  async function plan(outfitId: string) {
    const res = await planTomorrow(outfitId);
    if ('error' in res) setError(res.error);
    else setPlanned(res.planned ? outfitId : null);
  }

  function adjust(title: string) {
    setText(`Ajuste « ${title} » : `);
    requestAnimationFrame(() => {
      grow();
      input.current?.focus();
    });
  }

  const asked = new Set(messages.filter((m) => m.author === 'user').map((m) => m.body));
  const suggestions = SUGGESTIONS.filter((s) => !asked.has(s));

  return (
    <main
      style={{
        maxWidth: 430, margin: '0 auto', minHeight: '100dvh',
        padding: `calc(env(safe-area-inset-top, 0px) + 6px) 16px ${ligneCredits ? 330 : 250}px`, display: 'flex', flexDirection: 'column', gap: 16,
      }}
    >
      {/* La capsule de Kodi (09/12, comme l'app) : les questions du mois, et « Nouvelle conversation ». */}
      <TabHeader
        title="Kodi"
        meta={busy ? 'réfléchit…' : unlimited ? undefined : `${usage.used} / ${usage.quota}`}
        actions={messages.length ? [{ icon: 'plus', label: 'Nouvelle conversation', onClick: () => { if (!busy) reset(); } }] : []}
      />

      <div role="log" aria-live="polite" aria-busy={busy} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <p
          className="pop"
          style={{ ...bubble, alignSelf: 'flex-start', background: 'var(--butter)', color: 'var(--butter-ink)', borderRadius: '20px 20px 20px 6px' }}
        >
          {name ? `Salut ${name}. ` : 'Salut. '}
          Dis-moi ce que tu as de prévu, je regarde ce que tu as déjà.
        </p>

        {messages.map((m, i) =>
          m.author === 'user' ? (
            <p
              key={m.id}
              style={{
                ...bubble, alignSelf: 'flex-end', background: 'var(--blue)', color: '#000000',
                borderRadius: '22px 22px 6px 22px',
              }}
            >
              {m.body}
            </p>
          ) : (
            <div key={m.id} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <p
                className="pop"
                style={{ ...bubble, alignSelf: 'flex-start', background: 'var(--butter)', color: 'var(--butter-ink)', borderRadius: '20px 20px 20px 6px' }}
              >
                {m.body}
              </p>
              {m.outfit ? (
                <OutfitCard outfit={m.outfit} assemble={!known.has(m.id)}>
                  <div style={{ display: 'flex', gap: 8 }}>
                    {/* Une tenue de secours (« local-… ») n'est pas enregistrée : elle se compose, elle ne se prévoit pas d'ici. */}
                    {m.outfit.id.startsWith('local-') ? null : (
                    <button
                      type="button"
                      onClick={() => plan(m.outfit!.id)}
                      aria-pressed={planned === m.outfit.id}
                      style={{
                        ...buttonPrimary, flex: 1, minHeight: 46, fontSize: 13.5, padding: '0 10px', whiteSpace: 'nowrap',
                      }}
                    >
                      {planned === m.outfit.id ? <><Icon name="check" size={16} />Prévue pour demain</> : 'Prévoir pour demain'}
                    </button>
                    )}
                    <button
                      type="button"
                      onClick={() => adjust(m.outfit!.title)}
                      disabled={closed}
                      style={{
                        ...buttonQuiet, flex: 1, minHeight: 46, fontSize: 14, fontWeight: 500, padding: '0 12px',
                        opacity: closed ? 0.5 : 1,
                      }}
                    >
                      Ajuster
                    </button>
                  </div>
                </OutfitCard>
              ) : null}
              {m.question ? (
                <div
                  className="pop"
                  style={{ ...bubble, alignSelf: 'flex-start', background: 'var(--butter)', color: 'var(--butter-ink)', borderRadius: '20px 20px 20px 6px', display: 'flex', flexDirection: 'column', gap: 3 }}
                >
                  <strong style={{ fontWeight: 600 }}>{m.question}</strong>
                  {i === messages.length - 1 && !busy ? <span style={{ fontSize: 12.5 }}>Ta réponse ne compte pas dans tes questions.</span> : null}
                </div>
              ) : null}
              {m.manque ? (
                <div
                  className="pop"
                  style={{ alignSelf: 'flex-start', maxWidth: '84%', background: 'var(--butter)', color: 'var(--butter-ink)', borderRadius: '20px 20px 20px 6px', padding: 10 }}
                >
                  <div style={{ background: '#ffffff', color: 'var(--butter-ink)', borderRadius: 16, padding: '10px 14px', display: 'flex', flexDirection: 'column', gap: 3 }}>
                    <span style={{ fontSize: 11, fontWeight: 500, letterSpacing: '0.08em', textTransform: 'uppercase' }}>Ce qui te manque</span>
                    <strong style={{ fontSize: 15, fontWeight: 600, lineHeight: 1.4 }}>{m.manque}</strong>
                  </div>
                  {i === messages.length - 1 ? (
                    <Link href="/dressing/ajouter" className="chip" style={{ marginTop: 8, display: 'inline-flex' }}>
                      Ajouter une pièce
                    </Link>
                  ) : null}
                </div>
              ) : null}
              {m.outfit && i === messages.length - 1 && !busy ? (
                <div className="pop" role="group" aria-label="Ajuster cette tenue" style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {suitesDe(m.variante).map((x) =>
                    x.prete ? (
                      <button key={x.label} type="button" className="chip" aria-pressed="true" onClick={() => variante(m)}>
                        {x.label}
                        <span style={{ fontSize: 11, fontWeight: 500, letterSpacing: '0.08em', textTransform: 'uppercase', marginLeft: 6 }}>prête</span>
                      </button>
                    ) : plusRien || tooFew ? null : (
                      <button key={x.label} type="button" className="chip" onClick={() => send(x.label)}>
                        {x.label}
                      </button>
                    ),
                  )}
                </div>
              ) : null}
            </div>
          ),
        )}

        {busy ? (
          <div
            className="pop"
            style={{ alignSelf: 'flex-start', background: 'var(--butter)', color: 'var(--butter-ink)', borderRadius: '22px 22px 22px 6px', padding: '8px 16px 8px 10px' }}
          >
            <KodeThinking phrases={THINKING.chat} size={24} every={1800} />
          </div>
        ) : null}
        {/* Marge = hauteur du champ fixe : la dernière bulle s'arrête au-dessus. */}
        <div ref={end} style={{ scrollMarginBottom: ligneCredits ? 320 : 240 }} />
      </div>

      <div
        style={{
          // La ligne des crédits remonte le bloc : sans cela, l'orbe de la barre la couvrait.
          position: 'fixed', left: 0, right: 0, bottom: 0,
          padding: `28px 16px calc(env(safe-area-inset-bottom, 0px) + ${ligneCredits ? 132 : 92}px)`, zIndex: 5,
          background: 'linear-gradient(to bottom, transparent, var(--bg) 30%)',
        }}
      >
        <div style={{ maxWidth: 350, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 10 }}>
          {error ? <ErrorNote>{error}</ErrorNote> : null}

          {tooFew ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, background: 'var(--ground)', borderRadius: 22, padding: 16 }}>
              <p style={{ fontSize: 13.5, lineHeight: 1.45 }}>
                Kodi compose avec tes pièces : il lui en faut au moins deux pour proposer une tenue.
              </p>
              <Link href="/dressing/ajouter" style={{ ...buttonPrimary, minHeight: 46, fontSize: 14 }}>
                Ajouter une pièce
              </Link>
            </div>
          ) : plusRien && !gratuite ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, background: 'var(--ground)', borderRadius: 22, padding: 16 }}>
              <p style={{ fontSize: 13.5, lineHeight: 1.45 }}>
                Il ne te reste aucun crédit. Tes questions reviennent le 1er du mois.
              </p>
              <Link href={BOUTIQUE} style={{ ...buttonPrimary, minHeight: 46, fontSize: 14 }}>
                Voir la boutique
              </Link>
            </div>
          ) : (
            <>
              {suggestions.length && !busy ? (
                <div data-scroll style={{ display: 'flex', gap: 7, overflowX: 'auto' }}>
                  {suggestions.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => send(s)}
                      className="chip"
                      style={{ flex: 'none', minHeight: 38, padding: '0 15px', fontSize: 13 }}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              ) : null}

              <form
                onSubmit={submit}
                data-composer
                style={{
                  background: 'var(--ground)', borderRadius: 24, padding: '6px 6px 6px 16px',
                  display: 'flex', alignItems: 'flex-end', gap: 8, boxShadow: 'var(--shadow-soft)',
                }}
              >
                <label htmlFor="kode-question" style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clipPath: 'inset(50%)' }}>
                  Ta question à Kodi
                </label>
                <textarea
                  id="kode-question"
                  ref={input}
                  rows={1}
                  value={text}
                  maxLength={600}
                  onChange={(e) => {
                    setText(e.target.value);
                    grow();
                  }}
                  onKeyDown={onKey}
                  placeholder={gratuite ? 'Réponds à Kodi' : 'Écris à Kodi…'}
                  style={{
                    flex: 1, border: 'none', outline: 'none', resize: 'none', background: 'transparent',
                    fontSize: 16, lineHeight: 1.4, padding: '11px 0', maxHeight: 120,
                  }}
                />
                <button
                  type="submit"
                  disabled={busy || !text.trim()}
                  aria-label="Envoyer"
                  className="btn btn-primary btn-icon"
                  style={{ width: 44, height: 44, minHeight: 44 }}
                >
                  <Icon name="arrowUp" size={19} />
                </button>
              </form>
              {ligneCredits ? (
                <p className="small muted" role="status" style={{ textAlign: 'center', lineHeight: 1.4 }}>
                  {`Tes questions du mois sont utilisées : chaque question prend 1 crédit. Il t’en reste ${credits}.`}
                </p>
              ) : null}
            </>
          )}
        </div>
      </div>
    </main>
  );
}
