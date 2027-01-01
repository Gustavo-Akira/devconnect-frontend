import {
  Box,
  Button,
  Container,
  IconButton,
  Stack,
  Tooltip,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import {
  isIncomingFriendRequest,
  useRelationPage,
} from './hooks/useRelationPage';
import type { Relation } from '../../../../shared/infra/services/relation/interface';
import { DataGrid, type GridColDef } from '@mui/x-data-grid';
import { Block, Person, Verified, Close } from '@mui/icons-material';

export const RelationPage = () => {
  const { state, actions } = useRelationPage();
  const theme = useTheme();
  const mobile = useMediaQuery(theme.breakpoints.down('sm'));
  const columns: GridColDef[] = [
    { field: 'ToProfileName', headerName: 'Name', flex: 1, minWidth: 150 },
    { field: 'Type', headerName: 'Type', flex: 1, minWidth: 100 },
    { field: 'Status', headerName: 'Status', flex: 2, minWidth: 250 },

    {
      field: 'actions',
      headerName: 'Actions',
      flex: 1,
      sortable: false,
      filterable: false,
      renderCell: (params) => (
        <>
          <Tooltip title="Block">
            <IconButton
              disabled={params.row.Type == 'BLOCK'}
              onClick={() => actions.blockAction(params.row.ToID)}
            >
              <Block
                color={params.row.Type != 'BLOCK' ? 'error' : 'disabled'}
              />
            </IconButton>
          </Tooltip>
          <Tooltip title="Open Profile">
            <IconButton onClick={() => actions.profileAction(params.row.ToID)}>
              <Person />
            </IconButton>
          </Tooltip>
        </>
      ),
    },
  ];

  const pendingActions = (row: Relation) => {
    const rejecting = state.rejectingIds.includes(row.FromID);
    const buttons = [
      {
        label: 'Aceitar pedido de amizade',
        shortLabel: 'Aceitar',
        icon: <Verified color="success" />,
        onClick: () => actions.acceptFriendRequest(row.FromID),
        disabled: rejecting,
      },
      ...(isIncomingFriendRequest(row, state.selfId)
        ? [
            {
              label: 'Recusar pedido de amizade',
              shortLabel: 'Recusar',
              icon: <Close color="error" />,
              onClick: () => actions.rejectFriendRequest(row),
              disabled: rejecting,
            },
          ]
        : []),
      {
        label: 'Bloquear usuário',
        shortLabel: 'Bloquear',
        icon: <Block color="error" />,
        onClick: () => actions.blockAction(row.FromID),
        disabled: rejecting,
      },
      {
        label: 'Abrir perfil',
        shortLabel: 'Perfil',
        icon: <Person />,
        onClick: () => actions.profileAction(row.FromID),
        disabled: false,
      },
    ];
    return (
      <Box
        sx={
          mobile
            ? {
                display: 'grid',
                gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                gap: 0.5,
              }
            : { display: 'flex' }
        }
      >
        {buttons.map(({ label, shortLabel, icon, onClick, disabled }) => (
          <Tooltip key={label} title={label}>
            <span style={{ display: 'flex' }}>
              {mobile ? (
                <Button
                  size="small"
                  fullWidth
                  aria-label={label}
                  disabled={disabled}
                  onClick={onClick}
                  startIcon={icon}
                  sx={{ minHeight: 36, justifyContent: 'flex-start', px: 1 }}
                >
                  {shortLabel}
                </Button>
              ) : (
                <IconButton
                  aria-label={label}
                  disabled={disabled}
                  onClick={onClick}
                >
                  {icon}
                </IconButton>
              )}
            </span>
          </Tooltip>
        ))}
      </Box>
    );
  };

  const pendingRelationColumns: GridColDef<Relation>[] = mobile
    ? [
        {
          field: 'FromProfileName',
          headerName: 'Name',
          flex: 1,
          minWidth: 0,
          renderCell: ({ row }) => (
            <Stack spacing={0.5} sx={{ width: '100%', minWidth: 0, py: 0.5 }}>
              <Typography
                variant="body2"
                fontWeight={600}
                noWrap
                title={row.FromProfileName}
              >
                {row.FromProfileName}
              </Typography>
              <Typography variant="caption" color="text.secondary" noWrap>
                {row.Type} · {row.Status}
              </Typography>
              {pendingActions(row)}
            </Stack>
          ),
        },
      ]
    : [
        {
          field: 'FromProfileName',
          headerName: 'Name',
          flex: 1,
          minWidth: 150,
        },
        { field: 'Type', headerName: 'Type', flex: 1, minWidth: 100 },
        { field: 'Status', headerName: 'Status', flex: 2, minWidth: 250 },
        {
          field: 'actions',
          headerName: 'Actions',
          flex: 1,
          minWidth: 180,
          sortable: false,
          filterable: false,
          renderCell: ({ row }) => pendingActions(row),
        },
      ];

  return (
    <Container>
      <Typography variant="h5" sx={{ mb: 3, fontWeight: 600, mt: 3 }}>
        Amizades e Bloqueios
      </Typography>
      <DataGrid
        columns={columns}
        paginationMode="server"
        rowCount={state.relations?.TotalItems}
        rows={state.relations?.Data}
        loading={state.loading}
        getRowId={(prop) => prop.ToID}
        pageSizeOptions={[20]}
        onPaginationModelChange={(model) => {
          if (model.page !== state.page) {
            console.log(model.page);
            actions.handlePageChange(model.page);
          }
        }}
      />
      <Typography variant="h5" sx={{ mb: 3, mt: 3, fontWeight: 600 }}>
        Pedidos de Amizade
      </Typography>
      <DataGrid
        columns={pendingRelationColumns}
        rowHeight={mobile ? 136 : 52}
        rows={state.pendingRequests || []}
        loading={state.loading}
        getRowId={(prop) => prop.FromID}
        pageSizeOptions={[20]}
      />
    </Container>
  );
};
