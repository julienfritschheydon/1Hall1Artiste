// Tests d'accessibilité et de parcours utilisateur du Rallye BD (/rallye).
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RallyeSpotGame } from '@/components/rallye/RallyeSpotGame';
import { setRallyeDetourReturn } from '@/hooks/useRallyeProgress';
import Rallye from '@/pages/Rallye';

vi.mock('@/hooks/useData', () => ({
  useData: () => ({
    events: [],
    locations: [],
    artists: [],
    getEventsByLocationId: () => [],
  }),
}));

vi.mock('@/services/firebaseAnalytics', () => ({
  analytics: {
    trackFeatureUse: vi.fn(),
  },
}));

vi.mock('react-confetti', () => ({
  default: () => null,
}));

function renderRallye() {
  return render(
    <MemoryRouter initialEntries={['/rallye']}>
      <Rallye />
    </MemoryRouter>
  );
}

describe('Rallye BD — accessibilité et parcours interactif', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
  });

  it('affiche l écran d accueil avec le crédit officiel de la Ville de Nantes', () => {
    renderRallye();
    expect(screen.getByRole('heading', { name: /Bonjour ! Moi c'est Pierre/i })).toBeInTheDocument();
    expect(screen.getByText(/Direction du Patrimoine et de l'Archéologie/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Embarquer avec Pierre/i })).toBeInTheDocument();
  });

  it('permet de basculer les réglages (role=switch) puis d accéder au Plan et à l alerte Tramway (Étape 6)', async () => {
    const user = userEvent.setup();
    renderRallye();

    await user.click(screen.getByRole('button', { name: /Embarquer avec Pierre/i }));
    const gpsSwitch = screen.getByRole('switch', { name: /Guidage GPS/i });
    expect(gpsSwitch).toHaveAttribute('aria-checked', 'true');
    await user.click(gpsSwitch);
    expect(gpsSwitch).toHaveAttribute('aria-checked', 'false');

    await user.click(screen.getByRole('button', { name: /C'est parti/i }));
    expect(screen.getByText(/Plan · Île Feydeau/i)).toBeInTheDocument();

    // Cliquer sur l'Étape 6 déclenche l'alerte Tramway (role="alert")
    const step6 = screen.getByRole('button', { name: /Étape 6 : Nord cours Olivier de Clisson/i });
    await user.click(step6);
    expect(screen.getByRole('alert')).toHaveTextContent(/Attention au tramway/i);

    // Ouvrir le Carnet d'enquête (role="dialog") et le fermer avec la touche Échap
    await user.click(screen.getByRole('button', { name: /Carnet/i }));
    expect(screen.getByRole('dialog', { name: /Carnet d'enquête de Pierre/i })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: /Carnet d'enquête de Pierre/i })).not.toBeInTheDocument();
  });

  it('affiche Q1 sur un seul écran (photo + question + plaques) puis gère Indice -> 2 erreurs -> Pierre me souffle -> Victoire', async () => {
    const user = userEvent.setup();
    renderRallye();

    await user.click(screen.getByRole('button', { name: /Embarquer avec Pierre/i }));
    await user.click(screen.getByRole('button', { name: /C'est parti/i }));
    await user.click(screen.getByRole('button', { name: /Jouer l'étape 1/i }));

    // Q1 est en mode 1 seul écran : contexte + question + plaques visibles d'emblée
    expect(screen.getByText(/Les marins demandent à la Vierge/i)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /À quel numéro de la place de la Petite Hollande/i })).toBeInTheDocument();

    // Indice + 2 erreurs -> bouton "Pierre me souffle"
    await user.click(screen.getByRole('button', { name: /Un indice de Pierre/i }));
    expect(screen.getByText(/Lève les yeux entre le 1er et le 2e étage/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'n° 1' }));
    expect(screen.queryByRole('button', { name: /Pierre me souffle/i })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'n° 2' }));
    const helpBtn = screen.getByRole('button', { name: /Pierre me souffle/i });
    expect(helpBtn).toBeInTheDocument();

    await user.click(helpBtn);
    expect(screen.getByRole('dialog', { name: /Réponse révélée par Pierre/i })).toBeInTheDocument();
    expect(screen.getByText(/Nouvel indice Carnet/i)).toBeInTheDocument();

    // Étape 2 (Q2) est aussi en mode 1 seul écran (les 4 photos pirates servent directement de choix)
    await user.click(screen.getByRole('button', { name: /Étape 2 sur le plan/i }));
    await user.click(screen.getByRole('button', { name: /Jouer l'étape 2/i }));
    expect(screen.getByRole('heading', { name: /Un petit détail montre que l'un d'eux/i })).toBeInTheDocument();
  });

  it('affiche un Diplôme 100 % positif sans mention de faux pas et permet de changer d équipage', async () => {
    const user = userEvent.setup();
    renderRallye();

    await user.click(screen.getByRole('button', { name: /Embarquer avec Pierre/i }));
    await user.click(screen.getByRole('button', { name: /C'est parti/i }));
    await user.click(screen.getByRole('button', { name: /Carnet/i }));
    await user.click(screen.getByRole('button', { name: /Voir mon diplôme/i }));

    expect(screen.getByText(/100 % positif · Export PNG/i)).toBeInTheDocument();
    expect(screen.queryByText(/faux pas/i)).not.toBeInTheDocument();
    expect(screen.getByText(/Direction du Patrimoine et de l'Archéologie/i)).toBeInTheDocument();

    const capitainesBtn = screen.getByRole('button', { name: /Les Capitaines/i });
    await user.click(capitainesBtn);
    expect(capitainesBtn).toHaveAttribute('aria-pressed', 'true');
  });

  it('reprend directement sur la feuille de victoire après un détour artiste et sans repasser par l accueil', () => {
    setRallyeDetourReturn({ stepIndex: 0, questionIndex: 0, solved: true });
    renderRallye();

    expect(screen.queryByRole('heading', { name: /Bonjour ! Moi c'est Pierre/i })).not.toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: /Bonne réponse/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Étape 2 sur le plan/i })).toBeInTheDocument();
  });

  it('conserve le numéro exact du défi Q15 (Défi #1) même si le défi #2 a été trouvé hors ordre', () => {
    render(
      <RallyeSpotGame
        spotsFound={[1]}
        spotMiss={null}
        spotMissOnCurrent={0}
        spotFeedback="Super œil ! Tu as déjà trouvé le défi #2 : Sculpture dans le fronton"
        solved={false}
        onTapPhoto={vi.fn()}
        onOpenZoom={vi.fn()}
        onRevealCurrent={vi.fn()}
      />
    );

    // Le défi restant en tête est toujours le #1 (ours sur le toit), jamais renuméroté "Défi 2/5"
    expect(screen.getByText('Défi #1')).toBeInTheDocument();
    expect(screen.queryByText(/Défi 2\/5/i)).not.toBeInTheDocument();
    expect(screen.getByText(/Un drôle d'animal s'est glissé/i)).toBeInTheDocument();
  });
});
