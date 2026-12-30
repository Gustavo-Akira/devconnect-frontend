import { useCallback, useEffect, useRef, useState } from 'react';
import { isAxiosError } from 'axios';
import type {
  Relation,
  RelationsResponse,
} from '../../../../../shared/infra/services/relation/interface';
import {
  getAllRelationsByUser,
  blockUser,
  getAllPendingRelationsByUser,
  acceptRelationRequest,
  rejectRelationRequest,
} from '../../../../../shared/infra/services/relation/relationService';
import { useAuth } from '../../../../../shared/context/auth/authContext';
import { useNotification } from '../../../../../shared/context/notification/notificationContext';
import { useNavigate } from 'react-router-dom';

export const isIncomingFriendRequest = (relation: Relation, selfId: number) =>
  relation.Type === 'FRIEND' &&
  relation.Status === 'PENDING' &&
  Number.isSafeInteger(selfId) &&
  selfId > 0 &&
  relation.ToID === selfId &&
  relation.FromID !== selfId &&
  Number.isSafeInteger(relation.FromID) &&
  relation.FromID > 0;

export const useRelationPage = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [relations, setRelations] = useState<RelationsResponse>();
  const [loading, setLoading] = useState<boolean>();
  const [page, setPage] = useState<number>(0);
  const [pendingRequests, setPendingRequests] = useState<Relation[]>();
  const { showNotification } = useNotification();
  const selfId = Number(user?.id);
  const rejecting = useRef(new Set<number>());
  const [rejectingIds, setRejectingIds] = useState<number[]>([]);
  const [refreshVersion, setRefreshVersion] = useState(0);
  const pendingFetchVersion = useRef(0);
  useEffect(() => {
    const userId = Number.parseInt(user!.id);
    setLoading(true);
    getAllRelationsByUser(userId, page)
      .then((relations) => {
        setRelations(relations);
      })
      .catch(() =>
        showNotification('Não foi possível atualizar as conexões.', 'error'),
      )
      .finally(() => {
        setLoading(false);
      });
  }, [user, page, refreshVersion, showNotification]);
  const fetchPendingRequests = useCallback(async () => {
    const requestVersion = ++pendingFetchVersion.current;
    try {
      const data = await getAllPendingRelationsByUser(selfId);
      if (requestVersion === pendingFetchVersion.current) {
        setPendingRequests(data);
      }
    } catch {
      if (requestVersion === pendingFetchVersion.current) {
        showNotification(
          'Não foi possível atualizar os pedidos de amizade.',
          'error',
        );
      }
    } finally {
      setLoading(false);
    }
  }, [selfId, showNotification]);

  useEffect(() => {
    fetchPendingRequests();
  }, [fetchPendingRequests]);

  const acceptFriendRequest = (id: number) => {
    const userId = Number.parseInt(user!.id);
    acceptRelationRequest(userId, id).then(() => {
      fetchPendingRequests();
      showNotification('Amizade aceita com sucesso', 'success');
      setPage(0);
    });
  };

  const rejectFriendRequest = async (relation: Relation) => {
    if (
      !isIncomingFriendRequest(relation, selfId) ||
      rejecting.current.has(relation.FromID)
    )
      return;
    const fromId = relation.FromID;
    rejecting.current.add(fromId);
    setRejectingIds([...rejecting.current]);
    try {
      await rejectRelationRequest(selfId, fromId);
      // Only remove after the server confirms; invalidate any older pending read.
      pendingFetchVersion.current++;
      setPendingRequests((previous) =>
        previous?.filter((item) => item.FromID !== fromId),
      );
      showNotification('Pedido de amizade recusado.', 'success');
      setRefreshVersion((version) => version + 1);
      await fetchPendingRequests();
    } catch (error) {
      if (isAxiosError(error) && error.response?.status === 409) {
        showNotification('O pedido mudou. Atualizando a lista.', 'error');
        setRefreshVersion((version) => version + 1);
        await fetchPendingRequests();
      } else {
        showNotification(
          'Não foi possível recusar o pedido. Tente novamente.',
          'error',
        );
      }
    } finally {
      rejecting.current.delete(fromId);
      setRejectingIds([...rejecting.current]);
    }
  };

  const blockAction = useCallback(
    (id: number) => {
      const userId = parseInt(user!.id);
      blockUser(userId, id).then(() => {
        setPage(0);
        showNotification('Usuário bloqueado com sucesso', 'success');
      });
    },
    [user, showNotification],
  );
  const profileAction = (id: number) => {
    navigate(`/profile/${id}`);
  };

  const handlePageChange = (newPage: number) => {
    setPage(newPage);
  };
  return {
    state: {
      relations,
      loading,
      page,
      pendingRequests,
      selfId,
      rejectingIds,
    },
    actions: {
      blockAction,
      profileAction,
      handlePageChange,
      acceptFriendRequest,
      rejectFriendRequest,
    },
  };
};
