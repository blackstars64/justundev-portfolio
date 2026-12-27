import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import Image from 'next/image';
import { projets, getProjet, type Projet, type EtudeDeCas } from '@/data/projets';
import styles from './projet.module.scss';

interface Props {
  params: Promise<{ slug: string }>;
}

export async function generateStaticParams() {
  return projets.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const projet = getProjet(slug);
  if (!projet) return {};
  return {
    title: projet.titre,
    description: projet.tagline,
    openGraph: {
      title: projet.titre,
      description: projet.tagline,
    },
  };
}

export default async function ProjetPage({ params }: Props) {
  const { slug } = await params;
  const projet = getProjet(slug);
  if (!projet) notFound();

  if (projet.etudeDeCas) {
    return <EtudeDeCasPage projet={projet} etude={projet.etudeDeCas} />;
  }

  return (
    <main>
      <article className={styles.page}>
        <div className={styles.glowTop} aria-hidden />

        {/* ── Hero ──────────────────────────────────────────────────────── */}
        <header className={styles.hero}>
          <div className={styles.inner}>
            <Link href="/projets" className={styles.back}>
              ← Projets
            </Link>

            <div className={styles.heroContent}>
              <span className={`${styles.statut} ${styles[`statut_${projet.statut.replace(' ', '_')}`]}`}>
                {projet.statut}
              </span>
              <h1 className={styles.titre}>{projet.titre}</h1>
              <p className={styles.tagline}>{projet.tagline}</p>

              <ul className={styles.stackList} role="list" aria-label="Stack technique">
                {projet.stack.map((tech) => (
                  <li key={tech} className={styles.stackBadge}>{tech}</li>
                ))}
              </ul>

              {(projet.lienDemo || projet.lienRepo) && (
                <div className={styles.links}>
                  {projet.lienDemo && (
                    <a
                      href={projet.lienDemo}
                      className={styles.btnPrimary}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Voir la démo
                    </a>
                  )}
                  {projet.lienRepo && (
                    <a
                      href={projet.lienRepo}
                      className={styles.btnOutline}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Code source
                    </a>
                  )}
                </div>
              )}
            </div>
          </div>
        </header>

        {/* ── Sections ──────────────────────────────────────────────────── */}
        <div className={styles.content}>
          <div className={styles.inner}>
            {projet.sections.map((section, i) => (
              <section key={section.titre} className={styles.section}>
                <div className={styles.sectionNumber} aria-hidden>
                  {String(i + 1).padStart(2, '0')}
                </div>
                <div className={styles.sectionBody}>
                  <h2 className={styles.sectionTitre}>{section.titre}</h2>
                  <p className={`${styles.sectionContenu} ${section.contenu.startsWith('[PLACEHOLDER]') ? styles.placeholder : ''}`}>
                    {section.contenu}
                  </p>
                </div>
              </section>
            ))}
          </div>
        </div>

        {/* ── Footer nav ────────────────────────────────────────────────── */}
        <div className={styles.footerNav}>
          <div className={styles.inner}>
            <Link href="/projets" className={styles.btnOutline}>
              ← Retour aux projets
            </Link>
            <Link href="/contact" className={styles.btnPrimary}>
              Discutons de votre projet
            </Link>
          </div>
        </div>

      </article>
    </main>
  );
}

// ── Gabarit étude de cas ────────────────────────────────────────────────────
// Lu de haut en bas par un client : le besoin, ce qui a été fait, le résultat,
// les visuels s'il y en a, puis la stack et l'appel à l'action. La stack n'est
// pas répétée dans le hero. Chaque bloc porte un attribut data-bloc stable.

function EtudeDeCasPage({ projet, etude }: { projet: Projet; etude: EtudeDeCas }) {
  const visuels = etude.visuels ?? [];

  return (
    <main>
      <article className={styles.page}>
        <div className={styles.glowTop} aria-hidden />

        {/* ── Hero ──────────────────────────────────────────────────────── */}
        <header className={styles.hero}>
          <div className={styles.inner}>
            <Link href="/projets" className={styles.back}>
              ← Projets
            </Link>

            <div className={styles.heroContent}>
              <span className={`${styles.statut} ${styles[`statut_${projet.statut.replace(' ', '_')}`]}`}>
                {projet.statut}
              </span>
              <h1 className={styles.titre}>{projet.titre}</h1>
              <p className={styles.tagline}>{projet.tagline}</p>
            </div>
          </div>
        </header>

        {/* ── Blocs ─────────────────────────────────────────────────────── */}
        <div className={styles.content}>
          <div className={`${styles.inner} ${styles.etude}`}>
            <section className={styles.bloc} data-bloc="probleme">
              <h2 className={styles.blocTitre}>Le besoin</h2>
              <p className={styles.blocTexte}>{etude.probleme}</p>
            </section>

            <section className={styles.bloc} data-bloc="solution">
              <h2 className={styles.blocTitre}>Ce que nous avons fait</h2>
              <p className={styles.blocTexte}>{etude.solution}</p>
            </section>

            <section className={styles.bloc} data-bloc="resultat">
              <h2 className={styles.blocTitre}>Le résultat</h2>
              <p className={styles.blocTexte}>{etude.resultat}</p>
            </section>

            {visuels.length > 0 && (
              <section className={styles.bloc} data-bloc="visuels">
                <h2 className={styles.blocTitre}>En images</h2>
                <div className={styles.visuels}>
                  {visuels.map((v) => (
                    <Image
                      key={v.src}
                      src={v.src}
                      alt={v.alt}
                      width={1200}
                      height={750}
                      sizes="(min-width: 768px) 390px, 100vw"
                      className={styles.visuel}
                    />
                  ))}
                </div>
              </section>
            )}

            <section className={styles.bloc} data-bloc="stack">
              <h2 className={styles.blocTitre}>Les technologies utilisées</h2>
              <ul className={styles.stackList} role="list" aria-label="Stack technique">
                {projet.stack.map((tech) => (
                  <li key={tech} className={styles.stackBadge}>{tech}</li>
                ))}
              </ul>
            </section>

            <section className={styles.bloc} data-bloc="action">
              <h2 className={styles.blocTitre}>Vous avez un besoin semblable ?</h2>
              <p className={styles.blocTexte}>
                Parlons-en : prenez rendez-vous pour un échange, ou écrivez-moi en quelques lignes.
              </p>
              <div className={styles.actionLiens}>
                <Link href="/calendrier" className={styles.btnPrimary}>
                  Prendre rendez-vous
                </Link>
                <Link href="/contact" className={styles.btnOutline}>
                  Écrire un message
                </Link>
              </div>
            </section>
          </div>
        </div>

        {/* ── Retour ────────────────────────────────────────────────────── */}
        <div className={styles.etudeRetour}>
          <div className={styles.inner}>
            <Link href="/projets" className={styles.btnOutline}>
              ← Retour aux projets
            </Link>
          </div>
        </div>

      </article>
    </main>
  );
}
