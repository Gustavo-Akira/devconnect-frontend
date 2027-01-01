import {
  render,
  screen,
  waitFor,
  fireEvent,
  act,
} from '@testing-library/react';
import { vi, type Mock } from 'vitest';
import { useAuth } from '../../../../../shared/context/auth/authContext';
import {
  getAllPendingRelationsByUser,
  getAllRelationsByUser,
  rejectRelationRequest,
  acceptRelationRequest,
} from '../../../../../shared/infra/services/relation/relationService';
import { RelationPage } from '..';
import { MemoryRouter, useLocation } from 'react-router-dom';

vi.mock('../../../../../shared/context/auth/authContext');
vi.mock('../../../../../shared/infra/services/relation/relationService');
const { showNotification } = vi.hoisted(() => ({ showNotification: vi.fn() }));
vi.mock(
  '../../../../../shared/context/notification/notificationContext',
  () => {
    return {
      useNotification: () => ({
        showNotification,
      }),
    };
  },
);

const Location = () => (
  <output data-testid="location">{useLocation().pathname}</output>
);

describe('RelationPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => vi.unstubAllGlobals());

  it('deve chamar getAllRelationsByUser com o ID do usuário', async () => {
    (useAuth as Mock).mockReturnValue({ user: { id: '10' } });

    (getAllRelationsByUser as Mock).mockResolvedValue({
      Data: [],
      TotalItems: 0,
    });

    (getAllPendingRelationsByUser as Mock).mockResolvedValue([]);

    render(
      <MemoryRouter>
        <RelationPage />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(getAllRelationsByUser).toHaveBeenCalledWith(10, 0);
    });
  });

  it('deve renderizar os nomes das relações retornadas', async () => {
    (useAuth as Mock).mockReturnValue({ user: { id: '10' } });

    (getAllRelationsByUser as Mock).mockResolvedValue({
      Data: [
        { ToProfileName: 'Alice', ToID: 12 },
        { ToProfileName: 'Bruno', ToID: 14 },
      ],
    });

    (getAllPendingRelationsByUser as Mock).mockResolvedValue([
      {
        FromProfileName: 'Akira',
        FromID: 25,
        ToID: 10,
        Type: 'FRIEND',
        Status: 'PENDING',
      },
    ]);

    render(
      <MemoryRouter>
        <RelationPage />
      </MemoryRouter>,
    );
    await waitFor(() => {
      expect(screen.getByText('Alice')).toBeInTheDocument();
      expect(screen.getByText('Bruno')).toBeInTheDocument();
      expect(screen.getByText('Akira')).toBeInTheDocument();
    });
  });

  const incoming = {
    FromID: 42,
    ToID: 17,
    FromProfileName: 'Alice',
    ToProfileName: 'Self',
    Type: 'FRIEND',
    Status: 'PENDING',
  };

  const renderRequests = async (extra: object[] = [], mobile = false) => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn((query: string) => ({
        matches: mobile && query.includes('max-width:'),
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    );

    (useAuth as Mock).mockReturnValue({ user: { id: '17' } });
    (getAllRelationsByUser as Mock).mockResolvedValue({
      Data: [],
      TotalItems: 0,
    });
    (getAllPendingRelationsByUser as Mock).mockResolvedValue([
      incoming,
      ...extra,
    ]);
    render(
      <MemoryRouter>
        <RelationPage />
        <Location />
      </MemoryRouter>,
    );
    return screen.findByRole('button', { name: 'Recusar pedido de amizade' });
  };

  it.each([false, true])(
    'opens the sender profile, not self (mobile=%s)',
    async (mobile) => {
      await renderRequests([], mobile);
      fireEvent.click(screen.getByRole('button', { name: 'Abrir perfil' }));
      expect(screen.getByTestId('location')).toHaveTextContent('/profile/42');
    },
  );

  it.each([false, true])(
    'only exposes rejection for incoming pending friendship and removes it after confirmation (mobile=%s)',
    async (mobile) => {
      let finish!: () => void;
      (rejectRelationRequest as Mock).mockReturnValueOnce(
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
      );
      const button = await renderRequests(
        [
          { ...incoming, FromID: 17, ToID: 55, FromProfileName: 'Enviado' },
          {
            ...incoming,
            FromID: 51,
            Type: 'BLOCK',
            FromProfileName: 'Bloqueio',
          },
          {
            ...incoming,
            FromID: 52,
            Status: 'ACCEPTED',
            FromProfileName: 'Aceito',
          },
        ],
        mobile,
      );
      if (mobile) {
        expect(button).toHaveTextContent('Recusar');
        expect(screen.getAllByText('FRIEND · PENDING')).toHaveLength(2);
      }
      expect(
        screen.getAllByRole('button', { name: 'Recusar pedido de amizade' }),
      ).toHaveLength(1);
      fireEvent.click(button);
      fireEvent.click(button);
      expect(rejectRelationRequest).toHaveBeenCalledTimes(1);
      expect(rejectRelationRequest).toHaveBeenCalledWith(17, 42);
      expect(button).toBeDisabled();
      expect(screen.getByText('Alice')).toBeInTheDocument();
      (getAllPendingRelationsByUser as Mock).mockResolvedValueOnce([]);
      await act(async () => finish());
      await waitFor(() =>
        expect(screen.queryByText('Alice')).not.toBeInTheDocument(),
      );
      expect(getAllPendingRelationsByUser).toHaveBeenCalledTimes(2);
      expect(getAllRelationsByUser).toHaveBeenCalledTimes(2);
      expect(acceptRelationRequest).not.toHaveBeenCalled();
      expect(showNotification).toHaveBeenCalledWith(
        'Pedido de amizade recusado.',
        'success',
      );
    },
  );

  it.each([false, true])(
    'preserves the pending request after a technical failure (mobile=%s)',
    async (mobile) => {
      (rejectRelationRequest as Mock).mockRejectedValueOnce(
        new Error('network'),
      );
      const button = await renderRequests([], mobile);
      fireEvent.click(button);
      await waitFor(() => expect(button).toBeEnabled());
      expect(screen.getByText('Alice')).toBeInTheDocument();
      expect(showNotification).toHaveBeenCalledWith(
        expect.stringContaining('Tente novamente'),
        'error',
      );
    },
  );

  it.each([false, true])(
    'reconciles a stale request on conflict without claiming success (mobile=%s)',
    async (mobile) => {
      (rejectRelationRequest as Mock).mockRejectedValueOnce({
        isAxiosError: true,
        response: { status: 409 },
      });
      const button = await renderRequests([], mobile);
      (getAllPendingRelationsByUser as Mock).mockResolvedValueOnce([]);
      fireEvent.click(button);
      await waitFor(() =>
        expect(screen.queryByText('Alice')).not.toBeInTheDocument(),
      );
      expect(showNotification).toHaveBeenCalledWith(
        'O pedido mudou. Atualizando a lista.',
        'error',
      );
      expect(showNotification).not.toHaveBeenCalledWith(
        expect.anything(),
        'success',
      );
    },
  );
});
