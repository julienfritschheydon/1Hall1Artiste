// Tests UI avec horloge simulée (vi.setSystemTime) : vérifie que la carte
// « Au programme, tout près » dans RallyeVictorySheet n'apparaît que le 3e week-end de septembre.
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RallyeVictorySheet } from '@/components/rallye/RallyeVictorySheet';
import { RALLYE_QUESTIONS, RALLYE_STEPS } from '@/data/rallyeData';

vi.mock('react-confetti', () => ({
  default: () => null,
}));

vi.mock('@/hooks/useData', () => ({
  useData: () => ({
    events: [],
    locations: [],
    artists: [],
    getEventsByLocationId: () => [
      {
        id: 'expo-test-artiste',
        title: 'Exposition Test Feydeau',
        time: '12h00 - 19h00',
        days: ['samedi', 'dimanche'],
        locationId: 'place-petite-hollande-3',
        locationName: '3 place de la Petite Hollande',
        artistId: 'test-artiste',
        artistName: 'Test Artiste',
        type: 'exposition',
      },
    ],
  }),
}));

function renderVictory() {
  return render(
    <MemoryRouter initialEntries={['/rallye']}>
      <RallyeVictorySheet
        question={RALLYE_QUESTIONS[0]}
        step={RALLYE_STEPS[0]}
        helped={false}
        lastInStep={true}
        isLastQuestion={false}
        onReplay={vi.fn()}
        onNext={vi.fn()}
      />
    </MemoryRouter>
  );
}

describe('RallyeVictorySheet — affichage conditionnel au 3e week-end de septembre', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('masque la carte exposition hors des Journées du Patrimoine (15 avril 2027)', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2027, 3, 15, 14, 0, 0));

    renderVictory();
    expect(screen.queryByText(/Au programme, tout près/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Exposition Test Feydeau/i)).not.toBeInTheDocument();
  });

  it('masque la carte exposition la veille des Journées du Patrimoine (vendredi 18 sept. 2026)', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 8, 18, 18, 0, 0));

    renderVictory();
    expect(screen.queryByText(/Au programme, tout près/i)).not.toBeInTheDocument();
  });

  it('affiche la carte exposition le samedi du 3e week-end de septembre (19 sept. 2026)', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 8, 19, 14, 0, 0));

    renderVictory();
    expect(screen.getByText(/Au programme, tout près/i)).toBeInTheDocument();
    expect(screen.getByText(/Exposition Test Feydeau/i)).toBeInTheDocument();
  });

  it('affiche la carte exposition le dimanche du 3e week-end de septembre (19 sept. 2027)', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2027, 8, 19, 15, 30, 0));

    renderVictory();
    expect(screen.getByText(/Au programme, tout près/i)).toBeInTheDocument();
    expect(screen.getByText(/Exposition Test Feydeau/i)).toBeInTheDocument();
  });

  it('masque à nouveau la carte dès le lundi suivant (20 sept. 2027)', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2027, 8, 20, 9, 0, 0));

    renderVictory();
    expect(screen.queryByText(/Au programme, tout près/i)).not.toBeInTheDocument();
  });
});
