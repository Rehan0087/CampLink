import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { AuthProvider } from './AuthContext';

describe('AuthProvider', () => {
  it('renders children when stored user JSON is invalid', () => {
    localStorage.setItem('user', '{not valid json');

    render(
      <AuthProvider>
        <div>ok</div>
      </AuthProvider>
    );

    expect(screen.getByText('ok')).toBeInTheDocument();
    expect(localStorage.getItem('user')).toBeNull();
  });
});

