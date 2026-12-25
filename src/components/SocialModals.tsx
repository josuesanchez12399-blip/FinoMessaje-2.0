import React, { useMemo, useState } from 'react';
import type { ChatMessage, FriendEntry, GroupEntry, ProfileData } from '../types';
import { CLIENT_ID, myKnownIds } from '../utils/media';
import { MiniAvatar } from './Avatar';

interface RoomMembersModalProps {
  open: boolean;
  currentRoom: string;
  currentUser: string;
  myProfile: ProfileData;
  myAvatarVideoUrl: string;
  friendsCount: number;
  roomPeers: Map<string, ProfileData>;
  peerProfiles: Map<string, ProfileData>;
  messages: ChatMessage[];
  isFriendId: (cid: string) => boolean;
  onClose: () => void;
  onOpenSocialHub: () => void;
  onOpenMyProfile: () => void;
  onOpenPeerProfile: (profile: Partial<ProfileData>) => void;
  onToggleFriend: (profile: Partial<ProfileData>) => void;
}

export const RoomMembersModal: React.FC<RoomMembersModalProps> = ({
  open,
  currentRoom,
  currentUser,
  myProfile,
  myAvatarVideoUrl,
  friendsCount,
  roomPeers,
  peerProfiles,
  messages,
  isFriendId,
  onClose,
  onOpenSocialHub,
  onOpenMyProfile,
  onOpenPeerProfile,
  onToggleFriend,
}) => {
  const members = useMemo(() => {
    const collected = new Map<string, ProfileData>();
    collected.set(CLIENT_ID, {
      ...myProfile,
      clientId: CLIENT_ID,
      name: currentUser || myProfile.name,
      isMe: true,
      stats: { ...myProfile.stats, friends: friendsCount },
    });
    roomPeers.forEach((p, pid) => {
      const cached = peerProfiles.get(pid) || {};
      collected.set(pid, { ...cached, ...p, clientId: pid });
    });
    messages.forEach((m) => {
      const sid = String(m.senderId || '');
      if (sid && !myKnownIds.has(sid) && !collected.has(sid)) {
        const cached = peerProfiles.get(sid) || {};
        collected.set(sid, {
          name: m.senderName || 'Participante',
          bio: 'En esta sala',
          avatarData: '',
          framePreset: 'none',
          customFrameColor: '#f5f5f7',
          customFrameStyle: 'solid',
          customFrameWidth: '4px',
          customFrameImg: '',
          music: { title: '', artist: '', player: '', isPlaying: false },
          game: { name: '' },
          stats: { messages: 0, stickers: 0, rooms: 0, friends: 0 },
          joinedRooms: [],
          ...cached,
          clientId: sid,
        });
      }
    });
    return Array.from(collected.values());
  }, [myProfile, currentUser, friendsCount, roomPeers, peerProfiles, messages]);

  return (
    <div
      className={`overlay-backdrop${open ? ' open' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label="Personas en la sala"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="glass-sheet-card">
        <div className="sheet-header">
          <h2 className="sheet-title">En esta sala</h2>
          <div className="chip-row">
            <button
              type="button"
              className="mini-chip active"
              onClick={() => {
                onClose();
                onOpenSocialHub();
              }}
            >
              Buscar / Amigos
            </button>
            <button
              className="icon-circle-btn glass-interactive"
              type="button"
              aria-label="Cerrar"
              onClick={onClose}
            >
              <svg viewBox="0 0 24 24">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>
        </div>
        <p className="activity-sub-text">
          {members.length} persona(s) en #{currentRoom}. Toca a alguien para ver su música, juegos y estadísticas.
        </p>

        <div className="social-list">
          {members.map((person) => {
            const actParts = [];
            if (person.music?.title) actParts.push(`🎵 ${person.music.title}`);
            if (person.game?.name) actParts.push(`🎮 ${person.game.name}`);
            const actText = actParts.join(' · ') || person.bio || 'Sin actividad reciente';
            const cid = String(person.clientId || '');
            const already = !person.isMe && isFriendId(cid);

            return (
              <div key={cid} className="person-card">
                <div
                  className="person-card-left"
                  onClick={() => {
                    onClose();
                    if (person.isMe) onOpenMyProfile();
                    else onOpenPeerProfile(person);
                  }}
                >
                  <MiniAvatar
                    profile={person}
                    size={42}
                    videoUrl={person.isMe ? myAvatarVideoUrl : undefined}
                  />
                  <div className="person-card-info">
                    <div className="person-card-name">
                      <span>{person.name || 'Usuario'}</span>
                      {person.isMe && (
                        <span
                          className="mini-pill-btn"
                          style={{ height: '20px', fontSize: '0.62rem', padding: '0 6px' }}
                        >
                          Tú
                        </span>
                      )}
                    </div>
                    <div className="person-card-sub">{actText}</div>
                  </div>
                </div>
                <div className="person-card-actions">
                  <button
                    type="button"
                    className="mini-pill-btn"
                    onClick={() => {
                      onClose();
                      if (person.isMe) onOpenMyProfile();
                      else onOpenPeerProfile(person);
                    }}
                  >
                    Perfil
                  </button>
                  {!person.isMe && (
                    <button
                      type="button"
                      className={`mini-pill-btn${already ? '' : ' primary'}`}
                      onClick={() => onToggleFriend(person)}
                    >
                      {already ? 'Amigo ✓' : '+ Amigo'}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

interface SocialHubModalProps {
  open: boolean;
  activeTab: 'search' | 'friends' | 'groups';
  directoryStatusText: string;
  directoryPeers: Map<string, ProfileData>;
  peerProfiles: Map<string, ProfileData>;
  friendsList: FriendEntry[];
  groupsList: GroupEntry[];
  isFriendId: (cid: string) => boolean;
  onChangeTab: (tab: 'search' | 'friends' | 'groups') => void;
  onClose: () => void;
  onRefreshDirectory: () => void;
  onAddById: (rawId: string) => void;
  onToggleFriend: (profile: Partial<ProfileData>) => void;
  onRemoveFriend: (cid: string) => void;
  onOpenDirectChat: (cid: string, name: string) => void;
  onOpenPeerProfile: (profile: Partial<ProfileData>) => void;
  onCreateGroup: (name: string, memberIds: string[]) => void;
  onJoinGroup: (group: GroupEntry) => void;
  onDeleteGroup: (groupId: string) => void;
  onToast: (msg: string) => void;
}

export const SocialHubModal: React.FC<SocialHubModalProps> = ({
  open,
  activeTab,
  directoryStatusText,
  directoryPeers,
  peerProfiles,
  friendsList,
  groupsList,
  isFriendId,
  onChangeTab,
  onClose,
  onRefreshDirectory,
  onAddById,
  onToggleFriend,
  onRemoveFriend,
  onOpenDirectChat,
  onOpenPeerProfile,
  onCreateGroup,
  onJoinGroup,
  onDeleteGroup,
  onToast,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [addByIdVal, setAddByIdVal] = useState('');
  const [groupName, setGroupName] = useState('');
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>([]);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const combined = new Map<string, ProfileData>();
    directoryPeers.forEach((p, id) => {
      if (!myKnownIds.has(id)) combined.set(id, { ...p, clientId: id, isOnlineDir: true });
    });
    peerProfiles.forEach((p, id) => {
      if (!myKnownIds.has(id)) combined.set(id, { ...(combined.get(id) || {}), ...p, clientId: id });
    });
    return Array.from(combined.values())
      .filter((p) => {
        if (!q) return true;
        const hay = `${p.name || ''} ${p.clientId || ''} ${p.bio || ''} ${p.music?.title || ''} ${
          p.game?.name || ''
        }`.toLowerCase();
        return hay.includes(q);
      })
      .sort((a, b) => (b.ts || 0) - (a.ts || 0));
  }, [directoryPeers, peerProfiles, searchQuery]);

  return (
    <div
      className={`overlay-backdrop${open ? ' open' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label="Personas, Amigos y Grupos"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="glass-sheet-card">
        <div className="sheet-header">
          <h2 className="sheet-title">Comunidad</h2>
          <button
            className="icon-circle-btn glass-interactive"
            type="button"
            aria-label="Cerrar"
            onClick={onClose}
          >
            <svg viewBox="0 0 24 24">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        <div className="friend-code-bar">
          <div style={{ minWidth: 0 }}>
            <div className="field-label">Tu ID de FinoMessage</div>
            <div className="friend-code-val">{CLIENT_ID}</div>
          </div>
          <button
            type="button"
            className="mini-pill-btn primary"
            onClick={async () => {
              try {
                if (navigator.clipboard) await navigator.clipboard.writeText(CLIENT_ID);
              } catch {
                // ignore
              }
              onToast('Tu ID fue copiado');
            }}
          >
            Copiar ID
          </button>
        </div>

        <div className="social-tabs-row" role="tablist">
          <button
            type="button"
            className={`social-tab-btn${activeTab === 'search' ? ' active' : ''}`}
            onClick={() => onChangeTab('search')}
          >
            Buscar
          </button>
          <button
            type="button"
            className={`social-tab-btn${activeTab === 'friends' ? ' active' : ''}`}
            onClick={() => onChangeTab('friends')}
          >
            Amigos
          </button>
          <button
            type="button"
            className={`social-tab-btn${activeTab === 'groups' ? ' active' : ''}`}
            onClick={() => onChangeTab('groups')}
          >
            Grupos
          </button>
        </div>

        {/* TAB 1: SEARCH PEOPLE */}
        {activeTab === 'search' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <div className="offline-status-box">{directoryStatusText}</div>
            <div className="inline-input-row">
              <input
                className="glass-input-sm"
                type="text"
                placeholder="Buscar por nombre, juego o canción…"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              <button type="button" className="mini-pill-btn" onClick={onRefreshDirectory}>
                Actualizar
              </button>
            </div>
            <div className="inline-input-row">
              <input
                className="glass-input-sm"
                type="text"
                placeholder="Agregar amigo pegando su ID…"
                value={addByIdVal}
                onChange={(e) => setAddByIdVal(e.target.value)}
              />
              <button
                type="button"
                className="mini-pill-btn primary"
                onClick={() => {
                  const trimmed = addByIdVal.trim();
                  if (!trimmed) {
                    onToast('Pega el ID de tu amigo');
                    return;
                  }
                  onAddById(trimmed);
                  setAddByIdVal('');
                }}
              >
                Agregar
              </button>
            </div>
            <div className="social-list">
              {!searchResults.length ? (
                <div className="offline-status-box">
                  {searchQuery.trim()
                    ? 'No se encontraron personas con ese filtro.'
                    : 'Aún no hay otros usuarios visibles en el directorio global. Comparte tu ID arriba o entra a la misma sala.'}
                </div>
              ) : (
                searchResults.map((person) => {
                  const act =
                    [
                      person.music?.title ? `🎵 ${person.music.title}` : '',
                      person.game?.name ? `🎮 ${person.game.name}` : '',
                    ]
                      .filter(Boolean)
                      .join(' · ') ||
                    person.bio ||
                    'Usuario de FinoMessage';
                  const cid = String(person.clientId || '');
                  const already = isFriendId(cid);
                  return (
                    <div key={cid} className="person-card">
                      <div
                        className="person-card-left"
                        onClick={() => onOpenPeerProfile(person)}
                      >
                        <MiniAvatar profile={person} size={42} />
                        <div className="person-card-info">
                          <div className="person-card-name">{person.name || 'Usuario'}</div>
                          <div className="person-card-sub">{act}</div>
                          <div className="person-card-activity">ID: {cid}</div>
                        </div>
                      </div>
                      <div className="person-card-actions">
                        <button
                          type="button"
                          className={`mini-pill-btn${already ? '' : ' primary'}`}
                          onClick={() => onToggleFriend(person)}
                        >
                          {already ? 'Amigo ✓' : '+ Amigo'}
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* TAB 2: FRIENDS LIST */}
        {activeTab === 'friends' && (
          <div className="social-list">
            {!friendsList.length ? (
              <div className="offline-status-box">
                Aún no tienes amigos guardados. Busca personas en la pestaña &quot;Buscar&quot; o desde una sala.
              </div>
            ) : (
              friendsList.map((friend) => {
                const live = directoryPeers.get(friend.id) || peerProfiles.get(friend.id);
                const merged = live
                  ? { ...friend, ...live, id: friend.id, clientId: friend.id }
                  : friend;
                const act =
                  [
                    merged.music?.title ? `🎵 ${merged.music.title}` : '',
                    merged.game?.name ? `🎮 ${merged.game.name}` : '',
                  ]
                    .filter(Boolean)
                    .join(' · ') ||
                  merged.bio ||
                  'Amigo de FinoMessage';
                return (
                  <div key={friend.id} className="person-card">
                    <div
                      className="person-card-left"
                      onClick={() => onOpenPeerProfile(merged)}
                    >
                      <MiniAvatar profile={merged} size={42} />
                      <div className="person-card-info">
                        <div className="person-card-name">{merged.name || 'Amigo'}</div>
                        <div className="person-card-sub">{act}</div>
                      </div>
                    </div>
                    <div className="person-card-actions">
                      <button
                        type="button"
                        className="mini-pill-btn primary"
                        onClick={() => onOpenDirectChat(friend.id, merged.name || 'Amigo')}
                      >
                        Chat
                      </button>
                      <button
                        type="button"
                        className="mini-pill-btn danger-ghost"
                        aria-label="Cancelar amistad"
                        title="Cancelar amistad"
                        onClick={() => onRemoveFriend(friend.id)}
                      >
                        Quitar
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* TAB 3: GROUPS */}
        {activeTab === 'groups' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <div className="section-card">
              <span className="field-label">Crear Nuevo Grupo</span>
              <input
                className="glass-input-sm"
                type="text"
                maxLength={28}
                placeholder="Nombre del grupo (ej. Escuadra)"
                value={groupName}
                onChange={(e) => setGroupName(e.target.value)}
              />
              <span className="field-label" style={{ marginTop: '2px' }}>
                Elige amigos para invitar
              </span>
              <div className="chip-row">
                {!friendsList.length ? (
                  <span className="activity-sub-text">
                    Agrega amigos primero para invitarlos, o crea el grupo y comparte su código.
                  </span>
                ) : (
                  friendsList.map((f) => {
                    const sel = selectedMemberIds.includes(f.id);
                    return (
                      <button
                        key={f.id}
                        type="button"
                        className={`mini-chip${sel ? ' active' : ''}`}
                        onClick={() =>
                          setSelectedMemberIds((prev) =>
                            prev.includes(f.id)
                              ? prev.filter((x) => x !== f.id)
                              : [...prev, f.id]
                          )
                        }
                      >
                        {f.name || f.id}
                      </button>
                    );
                  })
                )}
              </div>
              <button
                type="button"
                className="btn-glass-action primary"
                onClick={() => {
                  const trimmed = groupName.trim();
                  if (!trimmed) {
                    onToast('Escribe un nombre para el grupo');
                    return;
                  }
                  onCreateGroup(trimmed, selectedMemberIds);
                  setGroupName('');
                  setSelectedMemberIds([]);
                }}
              >
                Crear Grupo e Invitar
              </button>
            </div>

            <div className="social-list">
              {!groupsList.length ? (
                <div className="offline-status-box">
                  No tienes grupos todavía. Crea uno arriba y envía invitación directa a tus amigos.
                </div>
              ) : (
                groupsList.map((grp) => {
                  const memberCount = Array.isArray(grp.members) ? grp.members.length : 1;
                  return (
                    <div key={grp.id} className="person-card">
                      <div className="person-card-left" onClick={() => onJoinGroup(grp)}>
                        <div className="person-card-info">
                          <div className="person-card-name">{grp.name}</div>
                          <div className="person-card-sub">
                            Sala: #{grp.roomCode} · {memberCount} miembro(s)
                          </div>
                        </div>
                      </div>
                      <div className="person-card-actions">
                        <button
                          type="button"
                          className="mini-pill-btn primary"
                          onClick={() => onJoinGroup(grp)}
                        >
                          Entrar
                        </button>
                        <button
                          type="button"
                          className="mini-pill-btn danger-ghost"
                          aria-label="Salir del grupo"
                          title="Salir del grupo"
                          onClick={() => onDeleteGroup(grp.id)}
                        >
                          Salir
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
