import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import axios from 'axios';
import { AuthProvider } from '../context/AuthContext';
import ActivityDetails from './ActivityDetails';

vi.mock('axios', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    defaults: { headers: { common: {} } },
  },
}));

const renderAt = (path) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <Routes>
          <Route path="/activities/:id" element={<ActivityDetails />} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>
  );

describe('ActivityDetails sports join skill prompt', () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('token', 'test-token');
    localStorage.setItem('user', JSON.stringify({ id: 1, role: 'student', name: 'Test User' }));
    axios.get.mockReset();
    axios.post.mockReset();
  });

  it('asks for skill level when joining a sports activity', async () => {
    const user = userEvent.setup();
    const activity = {
      id: 1,
      title: 'Pickup Basketball',
      description: 'Weekly run at the gym.',
      location: 'Gym',
      start_time: '2026-01-02T10:00:00.000Z',
      end_time: '2026-01-02T11:00:00.000Z',
      tags: ['Sports'],
      capacity: 20,
      participant_count: 3,
      organizer_id: 2,
      prizes: [],
    };

    axios.get
      .mockResolvedValueOnce({ data: activity }) // activity details
      .mockResolvedValueOnce({ data: {} }) // participation-status
      .mockResolvedValueOnce({ data: { ...activity, participant_count: 4 } }); // refresh after join
    axios.post.mockResolvedValueOnce({ data: { message: 'RSVP accepted', status: 'accepted' } });

    renderAt('/activities/1');

    expect(await screen.findByText('Pickup Basketball')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /join group/i }));

    expect(screen.getByRole('dialog', { name: /select skill level/i })).toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: /advanced/i }));
    await user.click(screen.getByRole('button', { name: /^join$/i }));

    await waitFor(() => {
      expect(axios.post).toHaveBeenCalledWith(
        expect.stringMatching(/\/activities\/1\/rsvp$/),
        expect.objectContaining({ skill_level: 'advanced' }),
        expect.any(Object)
      );
    });
  });
});
