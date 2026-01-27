import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import axios from 'axios';
import { AuthProvider } from '../context/AuthContext';
import Home from './Home';

vi.mock('axios', () => ({
  default: {
    get: vi.fn(),
    defaults: { headers: { common: {} } },
  },
}));

const sampleActivities = [
  {
    id: 1,
    title: 'Physics Study Group',
    description: 'Weekly problem sets and exam prep.',
    tags: ['Study Groups'],
    capacity: 30,
    participant_count: 5,
    location: 'Library',
    start_time: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 2,
    title: 'Basketball Club',
    description: 'Pickup games and intramurals.',
    tags: ['Sports'],
    capacity: 35,
    participant_count: 12,
    location: 'Gym',
    start_time: '2026-01-02T00:00:00.000Z',
  },
  {
    id: 3,
    title: 'Campus Social Mixer',
    description: 'Meet new people and make friends.',
    tags: ['Social Events'],
    capacity: 10,
    participant_count: 2,
    location: 'Student Center',
    start_time: '2026-01-03T00:00:00.000Z',
  },
];

const renderHome = () =>
  render(
    <MemoryRouter>
      <AuthProvider>
        <Home />
      </AuthProvider>
    </MemoryRouter>
  );

describe('Home feed search and category filters', () => {
  beforeEach(() => {
    localStorage.clear();
    axios.get.mockReset();
    axios.get.mockResolvedValueOnce({ data: sampleActivities });
  });

  it('filters by typing and toggling category chips', async () => {
    const user = userEvent.setup();
    renderHome();

    expect(await screen.findByText('Physics Study Group')).toBeInTheDocument();
    expect(screen.getByText('Basketball Club')).toBeInTheDocument();

    const input = screen.getByPlaceholderText(/search groups and events/i);

    await user.type(input, 'physics');
    expect(screen.getByText('Physics Study Group')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText('Basketball Club')).not.toBeInTheDocument());

    await user.clear(input);
    expect(await screen.findByText('Basketball Club')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /filter categories/i }));

    await user.click(screen.getByRole('button', { name: /^sports$/i }));
    expect(screen.getByText('Basketball Club')).toBeInTheDocument();
    expect(screen.queryByText('Physics Study Group')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^study groups$/i }));
    expect(screen.getByText('Basketball Club')).toBeInTheDocument();
    expect(screen.getByText('Physics Study Group')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^sports$/i }));
    expect(screen.queryByText('Basketball Club')).not.toBeInTheDocument();
    expect(screen.getByText('Physics Study Group')).toBeInTheDocument();
  });
});
