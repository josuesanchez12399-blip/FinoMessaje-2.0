import React, { useEffect, useMemo, useRef, useState } from 'react';
import type {
  ChatMeta,
  FriendEntry,
  GroupEntry,
  ProfileData,
  TransportMode,
  UserStatusItem,
  WorkshopIconPackItem,
  WorkshopIconSlots,
} from '../types';
import { CLIENT_ID, computeDmRoomCode, formatChatTimeShort, sanitizeRoom } from '../utils/media';
import { MiniAvatar } from './Avatar';

interface EntryHubProps {
  active: boolean;
  myProfile: ProfileData;
  myAvatarVideoUrl: string;
  pauseVideos: boolean;
  bgmPlayingNow: boolean;
  hidePou?: boolean;
  friendsList: FriendEntry[];
  groupsList: GroupEntry[];
  chatMetaMap: Record<string, ChatMeta>;
  directoryPeers: Map<string, ProfileData>;
  peerProfiles: Map<string, ProfileData>;
  roomPeers: Map<string, ProfileData>;
  selectedTransport: TransportMode;
  usernameInput: string;
  roomInput: string;
  onChangeUsername: (val: string) => void;
  onChangeRoom: (val: string) => void;
  onSelectTransport: (mode: TransportMode) => void;
  onOpenMyProfile: () => void;
  onOpenPeerProfile: (profile: Partial<ProfileData>) => void;
  onOpenMusicSettings: () => void;
  onOpenCredits: () => void;
  onOpenSettings: () => void;
  onOpenTutorial: () => void;
  onOpenFavorites: () => void;
  onToggleHidePou?: () => void;
  onOpenWorkshop?: () => void;
  activeIconPack?: WorkshopIconPackItem | null;
  pendingMailCount?: number;
  onOpenMail?: () => void;
  visibleStatuses?: UserStatusItem[];
  onOpenStatusesModal?: (editStatus?: UserStatusItem | null) => void;
  onDeleteStatus?: (statusId: string) => void;
  onViewStatuses?: (authorId: string) => void;
  onOpenSocialHub: (tab: 'search' | 'friends' | 'groups') => void;
  onOpenDirectChat: (peerCid: string, peerName: string, autoCall?: '' | 'audio' | 'video') => void;
  onJoinGroup: (group: GroupEntry) => void;
  onJoinRoom: (name: string, room: string) => void;
  onQuickChatAction?: (info: {
    roomCode: string;
    title: string;
    type: 'dm' | 'group' | 'room';
    peerId?: string;
    groupId?: string;
  }) => void;
  onToast: (msg: string) => void;
}

const MODE_HINTS: Record<TransportMode, string> = {
  internet: 'Habla desde distintos Wi-Fi, datos móviles o países usando el mismo código de sala.',
  bluetooth: 'Mensajes, fotos y stickers sin internet vía Bluetooth (puente local entre pestañas en web).',
  hotspot: 'Conecta otro celular a tu Hotspot y usa el mismo código de sala para chatear, mandar stickers y llamar.',
};

function getPrivacyShort(st: UserStatusItem): string {
  if (st.privacy === 'selected') return `Solo ${st.targetIds?.length || 0}`;
  if (st.privacy === 'except') return `Excepto ${st.targetIds?.length || 0}`;
  return 'Todos';
}

export const EntryHub: React.FC<EntryHubProps> = ({
  active,
  myProfile,
  myAvatarVideoUrl,
  pauseVideos,
  bgmPlayingNow,
  hidePou = false,
  friendsList,
  groupsList,
  chatMetaMap,
  directoryPeers,
  peerProfiles,
  roomPeers,
  selectedTransport,
  usernameInput,
  roomInput,
  onChangeUsername,
  onChangeRoom,
  onSelectTransport,
  onOpenMyProfile,
  onOpenPeerProfile,
  onOpenMusicSettings,
  onOpenCredits,
  onOpenSettings,
  onOpenTutorial,
  onOpenFavorites,
  onToggleHidePou,
  onOpenWorkshop,
  activeIconPack = null,
  pendingMailCount = 0,
  onOpenMail,
  visibleStatuses = [],
  onOpenStatusesModal,
  onDeleteStatus,
  onViewStatuses,
  onOpenSocialHub,
  onOpenDirectChat,
  onJoinGroup,
  onJoinRoom,
  onQuickChatAction,
  onToast,
}) => {
  const [activeTab, setActiveTab] = useState<'chats' | 'statuses' | 'contacts' | 'rooms'>('chats');
  const [slideDir, setSlideDir] = useState<'next' | 'prev'>('next');
  const [chatFilter, setChatFilter] = useState<'all' | 'online' | 'groups' | 'rooms'>('all');
  const [chatsSearch, setChatsSearch] = useState('');
  const [contactsSearch, setContactsSearch] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmDelStatusId, setConfirmDelStatusId] = useState<string | null>(null);
  const menuWrapRef = useRef<HTMLDivElement | null>(null);

  const switchTab = (next: 'chats' | 'statuses' | 'contacts' | 'rooms') => {
    if (next === activeTab) return;
    const order = ['chats', 'statuses', 'contacts', 'rooms'] as const;
    setSlideDir(order.indexOf(next) > order.indexOf(activeTab) ? 'next' : 'prev');
    setActiveTab(next);
  };

  useEffect(() => {
    if (!menuOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (menuWrapRef.current && !menuWrapRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

  const renderSlotIcon = (slot: keyof WorkshopIconSlots, fallback: React.ReactNode) => {
    const val = activeIconPack?.customIcons?.[slot]?.trim();
    if (!val) return fallback;
    if (val.startsWith('data:image/')) {
      return <img src={val} alt="" className="ws-custom-icon-img" />;
    }
    return <span style={{ fontSize: '0.96rem', lineHeight: 1 }}>{val}</span>;
  };

  const chatsList = useMemo(() => {
    interface ChatListItem {
      roomCode: string;
      type: 'dm' | 'group' | 'room';
      title: string;
      peerObj?: FriendEntry & Partial<ProfileData>;
      groupObj?: GroupEntry;
      isOnline: boolean;
      lastText: string;
      lastTs: number;
    }

    const itemsMap = new Map<string, ChatListItem>();

    friendsList.forEach((friend) => {
      const dmRoom = computeDmRoomCode(friend.id);
      const live = directoryPeers.get(friend.id) || peerProfiles.get(friend.id);
      const merged = live
        ? { ...friend, ...live, id: friend.id, clientId: friend.id }
        : friend;
      const meta: Partial<ChatMeta> = chatMetaMap[dmRoom] || {};
      const actSub =
        [
          merged.music?.title ? `🎵 ${merged.music.title}` : '',
          merged.game?.name ? `🎮 ${merged.game.name}` : '',
        ]
          .filter(Boolean)
          .join(' · ') ||
        merged.bio ||
        'Toca para chatear';

      itemsMap.set(dmRoom, {
        roomCode: dmRoom,
        type: 'dm',
        title: merged.name || 'Amigo',
        peerObj: merged,
        isOnline: Boolean(directoryPeers.has(friend.id) || roomPeers.has(friend.id)),
        lastText: meta.lastText || actSub,
        lastTs: meta.lastTs || friend.addedAt || 0,
      });
    });

    groupsList.forEach((grp) => {
      const meta: Partial<ChatMeta> = chatMetaMap[grp.roomCode] || {};
      const memberCount = Array.isArray(grp.members) ? grp.members.length : 1;
      itemsMap.set(grp.roomCode, {
        roomCode: grp.roomCode,
        type: 'group',
        groupObj: grp,
        title: grp.name || 'Grupo',
        isOnline: false,
        lastText: meta.lastText || `Grupo · ${memberCount} miembro(s)`,
        lastTs: meta.lastTs || grp.createdAt || 0,
      });
    });

    (myProfile.joinedRooms || []).forEach((r) => {
      if (!r || itemsMap.has(r)) return;
      const meta: Partial<ChatMeta> = chatMetaMap[r] || {};
      itemsMap.set(r, {
        roomCode: r,
        type: 'room',
        title: meta.title || `#${r}`,
        isOnline: false,
        lastText: meta.lastText || `Sala #${r}`,
        lastTs: meta.lastTs || 0,
      });
    });

    return Array.from(itemsMap.values()).sort((a, b) => (b.lastTs || 0) - (a.lastTs || 0));
  }, [friendsList, groupsList, myProfile.joinedRooms, chatMetaMap, directoryPeers, peerProfiles, roomPeers]);

  const onlineCount = useMemo(
    () => chatsList.filter((it) => it.isOnline).length,
    [chatsList]
  );

  const filteredChats = useMemo(() => {
    const q = chatsSearch.trim().toLowerCase();
    return chatsList.filter((it) => {
      if (chatFilter === 'online' && !it.isOnline) return false;
      if (chatFilter === 'groups' && it.type !== 'group') return false;
      if (chatFilter === 'rooms' && it.type !== 'room') return false;
      if (!q) return true;
      return `${it.title} ${it.roomCode} ${it.lastText}`.toLowerCase().includes(q);
    });
  }, [chatsList, chatsSearch, chatFilter]);

  const filteredContacts = useMemo(() => {
    const q = contactsSearch.trim().toLowerCase();
    const sorted = [...friendsList]
      .map((friend) => {
        const live = directoryPeers.get(friend.id) || peerProfiles.get(friend.id);
        return live ? { ...friend, ...live, id: friend.id, clientId: friend.id } : friend;
      })
      .sort((a, b) => (a.name || '').localeCompare(b.name || ''));

    if (!q) return sorted;
    return sorted.filter((f) =>
      `${f.name || ''} ${f.bio || ''} ${f.music?.title || ''} ${f.game?.name || ''}`
        .toLowerCase()
        .includes(q)
    );
  }, [friendsList, directoryPeers, peerProfiles, contactsSearch]);

  const socialCount = friendsList.length + groupsList.length;

  const myActiveStatuses = useMemo(() => {
    const now = Date.now();
    return visibleStatuses.filter((s) => s.authorId === CLIENT_ID && s.expiresAt > now);
  }, [visibleStatuses]);

  const contactStatusGroups = useMemo(() => {
    const now = Date.now();
    const map = new Map<
      string,
      {
        authorId: string;
        authorName: string;
        authorAvatar?: string;
        authorFrame?: ProfileData['framePreset'];
        lastTs: number;
        items: UserStatusItem[];
      }
    >();
    visibleStatuses.forEach((st) => {
      if (st.authorId === CLIENT_ID || st.expiresAt <= now) return;
      const existing = map.get(st.authorId);
      if (existing) {
        existing.items.push(st);
        if (st.createdAt > existing.lastTs) existing.lastTs = st.createdAt;
      } else {
        map.set(st.authorId, {
          authorId: st.authorId,
          authorName: st.authorName,
          authorAvatar: st.authorAvatar,
          authorFrame: st.authorFrame,
          lastTs: st.createdAt,
          items: [st],
        });
      }
    });
    return Array.from(map.values()).sort((a, b) => b.lastTs - a.lastTs);
  }, [visibleStatuses]);

  const handleRandomRoom = () => {
    const words = ['obsidiana', 'plata', 'cristal', 'lunar'];
    const code = `${words[Math.floor(Math.random() * words.length)]}${Math.floor(100 + Math.random() * 900)}`;
    onChangeRoom(code);
  };

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const name = usernameInput.trim() || myProfile.name || 'Usuario';
    const room = sanitizeRoom(roomInput);
    if (!room) {
      onToast('Escribe un código de sala');
      return;
    }
    onJoinRoom(name, room);
  };

  const headerTitle =
    activeTab === 'statuses'
      ? 'Estados'
      : activeTab === 'contacts'
      ? 'Contactos'
      : activeTab === 'rooms'
      ? 'Salas'
      : 'FinoMessage';

  return (
    <section
      id="entryScreen"
      className={`screen entry-screen fino-canvas${active ? ' active' : ''}`}
      aria-label="Menú principal"
    >
      {/* FinoMessage Clean Editorial Header */}
      <header className="wa-topbar fino-topbar">
        <div className="wa-topbar-left">
          <h1 key={headerTitle} className="wa-brand-wordmark fino-brand-wordmark fino-title-swap">
            {headerTitle}
          </h1>
          <span className="fino-brand-rule" aria-hidden="true" />
        </div>

        <div className="wa-topbar-actions">
          <button
            id="openMusicEntryBtn"
            className={`wa-ghost-icon-btn${bgmPlayingNow ? ' active' : ''}`}
            type="button"
            aria-label="Música de fondo"
            onClick={onOpenMusicSettings}
          >
            {renderSlotIcon(
              'music',
              <svg viewBox="0 0 24 24">
                <path d="M9 18V5l12-2v13" />
                <circle cx="6" cy="18" r="3" />
                <circle cx="18" cy="16" r="3" />
              </svg>
            )}
          </button>

          {onOpenMail && (
            <button
              id="openMailEntryBtn"
              className="wa-ghost-icon-btn"
              type="button"
              aria-label="Correo y solicitudes"
              style={{ position: 'relative' }}
              onClick={onOpenMail}
            >
              {renderSlotIcon(
                'mail',
                <svg viewBox="0 0 24 24">
                  <rect x="3" y="5" width="18" height="14" rx="2" />
                  <polyline points="3 7 12 13 21 7" />
                </svg>
              )}
              {pendingMailCount > 0 && (
                <span className="mail-badge-dot">
                  {pendingMailCount > 9 ? '9+' : pendingMailCount}
                </span>
              )}
            </button>
          )}

          {onOpenWorkshop && (
            <button
              id="openWorkshopEntryBtn"
              className="wa-ghost-icon-btn"
              type="button"
              aria-label="Workshop de mods"
              onClick={onOpenWorkshop}
            >
              {renderSlotIcon(
                'mods',
                <svg viewBox="0 0 24 24">
                  <path d="M12 2L2 7l10 5 10-5-10-5z" />
                  <path d="M2 17l10 5 10-5" />
                  <path d="M2 12l10 5 10-5" />
                </svg>
              )}
            </button>
          )}

          <button
            id="entryProfileBtn"
            className="wa-avatar-top-btn"
            type="button"
            aria-label="Mi perfil"
            onClick={onOpenMyProfile}
          >
            <MiniAvatar
              profile={myProfile}
              size={30}
              videoUrl={myAvatarVideoUrl}
              pauseVideos={pauseVideos}
              innerBorderNone
            />
          </button>

          <div ref={menuWrapRef} className="wa-menu-wrap">
            <button
              id="openMainMenuBtn"
              className="wa-ghost-icon-btn"
              type="button"
              aria-label="Más opciones"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((v) => !v)}
            >
              <svg viewBox="0 0 24 24">
                <circle cx="12" cy="5" r="1.6" fill="currentColor" stroke="none" />
                <circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none" />
                <circle cx="12" cy="19" r="1.6" fill="currentColor" stroke="none" />
              </svg>
            </button>

            {menuOpen && (
              <div className="wa-dropdown-menu" role="menu">
                <button
                  type="button"
                  role="menuitem"
                  className="wa-dropdown-item"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenMyProfile();
                  }}
                >
                  <span>Mi perfil</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="wa-dropdown-item"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenFavorites();
                  }}
                >
                  <span>Mensajes favoritos</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="wa-dropdown-item"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenSocialHub('groups');
                  }}
                >
                  <span>Nuevo grupo</span>
                </button>
                {onToggleHidePou && (
                  <button
                    type="button"
                    role="menuitem"
                    className="wa-dropdown-item"
                    onClick={() => {
                      onToggleHidePou();
                      setMenuOpen(false);
                    }}
                  >
                    <span>{hidePou ? 'Mostrar a Pou' : 'Ocultar a Pou'}</span>
                    <span className={`wa-menu-state-pill${hidePou ? ' on' : ''}`}>
                      {hidePou ? 'Oculto' : 'Visible'}
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  role="menuitem"
                  className="wa-dropdown-item"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenSettings();
                  }}
                >
                  <span>Ajustes</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="wa-dropdown-item"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenTutorial();
                  }}
                >
                  <span>Tutorial</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="wa-dropdown-item"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenCredits();
                  }}
                >
                  <span>Créditos</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* PANE 1: CHATS — Clean Pulse Strip + Filter Chips + Floating Glass Cards */}
      {activeTab === 'chats' && (
        <div key="pane-chats" className={`wa-pane wa-pane-enter fino-pane-${slideDir}`}>
          {/* Compact 2-Card Status & Rooms Strip (no nested buttons, no overlap) */}
          <div className="fino-pulse-strip" role="region" aria-label="Accesos rápidos">
            <div
              className={`fino-pulse-card${myActiveStatuses.length > 0 ? ' is-live' : ''}`}
              role="button"
              tabIndex={0}
              onClick={() => {
                if (myActiveStatuses.length > 0 && onViewStatuses) onViewStatuses(CLIENT_ID);
                else onOpenStatusesModal?.(null);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  if (myActiveStatuses.length > 0 && onViewStatuses) onViewStatuses(CLIENT_ID);
                  else onOpenStatusesModal?.(null);
                }
              }}
            >
              <span className="fino-pulse-avatar fino-squircle">
                <MiniAvatar
                  profile={myProfile}
                  size={36}
                  videoUrl={myAvatarVideoUrl}
                  pauseVideos={pauseVideos}
                  innerBorderNone
                />
              </span>
              <div className="fino-pulse-text">
                <strong>Mi estado</strong>
                <span>
                  {myActiveStatuses.length > 0
                    ? `${myActiveStatuses.length} activo${myActiveStatuses.length === 1 ? '' : 's'}`
                    : 'Añadir'}
                </span>
              </div>
              <button
                type="button"
                className="fino-pulse-add"
                aria-label="Publicar nuevo estado"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenStatusesModal?.(null);
                }}
              >
                +
              </button>
            </div>

            <button
              type="button"
              className={`fino-pulse-card compact${contactStatusGroups.length > 0 ? ' is-live' : ''}`}
              onClick={() => {
                if (contactStatusGroups.length > 0) switchTab('statuses');
                else switchTab('rooms');
              }}
            >
              <span className="fino-pulse-dot-wrap">
                <span className={`fino-pulse-indicator${contactStatusGroups.length > 0 ? ' live' : ''}`} />
              </span>
              <div className="fino-pulse-text">
                <strong>{contactStatusGroups.length > 0 ? 'Estados' : 'Salas'}</strong>
                <span>
                  {contactStatusGroups.length > 0
                    ? `${contactStatusGroups.length} nuevo${contactStatusGroups.length === 1 ? '' : 's'}`
                    : 'Por código'}
                </span>
              </div>
            </button>
          </div>

          <div className="wa-search-wrap fino-search-wrap">
            <div className="wa-search-bar fino-search-bar">
              <svg viewBox="0 0 24 24">
                <circle cx="11" cy="11" r="8" />
                <line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
              <input
                className="wa-search-input"
                type="search"
                placeholder="Buscar chats, amigos o grupos…"
                value={chatsSearch}
                onChange={(e) => setChatsSearch(e.target.value)}
              />
            </div>
          </div>

          {/* Clean Filter Chips */}
          <div className="fino-filter-chips" role="tablist" aria-label="Filtrar conversaciones">
            {(
              [
                { id: 'all', label: 'Todos' },
                { id: 'online', label: `En línea${onlineCount > 0 ? ` (${onlineCount})` : ''}` },
                { id: 'groups', label: 'Grupos' },
                { id: 'rooms', label: 'Salas' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                role="tab"
                aria-selected={chatFilter === f.id}
                className={`fino-filter-chip${chatFilter === f.id ? ' active' : ''}`}
                onClick={() => setChatFilter(f.id)}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="wa-list-scroll wa-chat-list fino-card-list">
            {!filteredChats.length ? (
              <div className="wa-empty-state fino-empty-state">
                <div className="fino-empty-badge fino-app-icon-box" aria-hidden="true">
                  <img
                    src="/assets/aistudio/.trashed-1800746653-585162_aa1d13f4.png"
                    alt=""
                    className="fino-app-icon-img"
                  />
                </div>
                <strong>
                  {chatsList.length ? 'Sin resultados en este filtro' : 'Aún no tienes chats'}
                </strong>
                <p>
                  {chatsList.length ? (
                    'Cambia el filtro superior o limpia tu búsqueda.'
                  ) : (
                    <>
                      Pulsa el botón <strong>+</strong> abajo para agregar amigos o entra a una sala en <em>Salas</em>.
                    </>
                  )}
                </p>
              </div>
            ) : (
              filteredChats.map((it) => {
                const init = (
                  it.title.replace('#', '').trim()[0] || (it.type === 'group' ? 'G' : '#')
                ).toUpperCase();
                const accentClass =
                  it.type === 'group'
                    ? 'accent-group'
                    : it.type === 'room'
                    ? 'accent-room'
                    : it.isOnline
                    ? 'accent-live'
                    : '';

                return (
                  <div
                    key={it.roomCode}
                    className={`wa-chat-row fino-card-row ${accentClass}`}
                    onClick={() => {
                      if (it.type === 'dm' && it.peerObj) {
                        onOpenDirectChat(it.peerObj.id, it.title);
                      } else if (it.type === 'group' && it.groupObj) {
                        onJoinGroup(it.groupObj);
                      } else {
                        const myName = (usernameInput || myProfile.name || 'Usuario').trim();
                        onJoinRoom(myName, it.roomCode);
                      }
                    }}
                  >
                    <div className="wa-avatar-slot fino-squircle">
                      {it.type === 'dm' && it.peerObj ? (
                        <MiniAvatar profile={it.peerObj} size={46} />
                      ) : (
                        <span
                          className="mini-avatar-wrap frame-none"
                          style={{ width: '46px', height: '46px' }}
                        >
                          <span className="mini-avatar-circle wa-group-avatar">{init}</span>
                        </span>
                      )}
                      {it.isOnline && <span className="wa-avatar-online-dot" aria-label="En línea" />}
                    </div>

                    <div className="wa-chat-body">
                      <div className="wa-chat-top">
                        <span className="wa-chat-name">{it.title}</span>
                        <span className="wa-chat-time fino-time-badge">
                          {formatChatTimeShort(it.lastTs)}
                        </span>
                      </div>
                      <div className="wa-chat-sub">
                        <span className="wa-chat-preview-text">{it.lastText}</span>
                      </div>
                    </div>

                    {onQuickChatAction && (
                      <button
                        type="button"
                        className="wa-row-menu-btn"
                        aria-label="Opciones del chat"
                        onClick={(e) => {
                          e.stopPropagation();
                          onQuickChatAction({
                            roomCode: it.roomCode,
                            title: it.title,
                            type: it.type,
                            peerId: it.peerObj?.id,
                            groupId: it.groupObj?.id,
                          });
                        }}
                      >
                        ⋮
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* PANE 2: ESTADOS — Floating Cards with full Edit / Delete / Privacy */}
      {activeTab === 'statuses' && (
        <div key="pane-statuses" className={`wa-pane wa-pane-enter fino-pane-${slideDir}`}>
          <div className="wa-list-scroll wa-statuses-pane fino-card-list">
            {/* My Status Card */}
            <div
              className="wa-chat-row fino-card-row"
              onClick={() => {
                if (myActiveStatuses.length > 0 && onViewStatuses) onViewStatuses(CLIENT_ID);
                else onOpenStatusesModal?.(null);
              }}
            >
              <div className="wa-status-avatar-wrap fino-squircle">
                <div className={`status-ring${myActiveStatuses.length > 0 ? ' active-fino' : ''}`}>
                  <MiniAvatar
                    profile={myProfile}
                    size={46}
                    videoUrl={myAvatarVideoUrl}
                    pauseVideos={pauseVideos}
                    innerBorderNone
                  />
                </div>
                <span
                  className="status-add-plus"
                  role="button"
                  tabIndex={0}
                  aria-label="Publicar estado"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenStatusesModal?.(null);
                  }}
                >
                  +
                </span>
              </div>

              <div className="wa-chat-body">
                <div className="wa-chat-top">
                  <span className="wa-chat-name">Mi estado</span>
                  {myActiveStatuses.length > 0 && (
                    <span className="wa-chat-time">
                      {myActiveStatuses.length} activo{myActiveStatuses.length === 1 ? '' : 's'}
                    </span>
                  )}
                </div>
                <div className="wa-chat-sub">
                  <span>
                    {myActiveStatuses.length > 0
                      ? 'Toca para ver o edita tus estados abajo'
                      : 'Toca para añadir una actualización'}
                  </span>
                </div>
              </div>
            </div>

            {/* Manage own statuses inline */}
            {myActiveStatuses.length > 0 && (
              <div className="wa-section-block">
                <div className="wa-section-label">Mis estados activos</div>
                {myActiveStatuses.map((st) => (
                  <div key={st.id} className="wa-my-status-item">
                    <div
                      className="status-mini-thumb"
                      style={{
                        background:
                          (st.kind === 'image' || st.kind === 'video') && st.mediaData
                            ? '#050507'
                            : st.bgStyle,
                      }}
                      onClick={() => onViewStatuses?.(CLIENT_ID)}
                    >
                      {st.kind === 'image' && st.mediaData ? (
                        <img src={st.mediaData} alt="" loading="lazy" />
                      ) : st.kind === 'video' ? (
                        <span>🎥</span>
                      ) : (
                        <span>Aa</span>
                      )}
                    </div>
                    <div
                      className="wa-chat-body"
                      style={{ cursor: 'pointer' }}
                      onClick={() => onViewStatuses?.(CLIENT_ID)}
                    >
                      <span className="wa-chat-name" style={{ fontSize: '0.86rem' }}>
                        {st.text || (st.kind === 'video' ? 'Video' : st.kind === 'image' ? 'Foto' : 'Estado')}
                      </span>
                      <span className="wa-chat-sub" style={{ fontSize: '0.72rem' }}>
                        {formatChatTimeShort(st.createdAt)} · 🔒 {getPrivacyShort(st)}
                      </span>
                    </div>

                    {confirmDelStatusId === st.id ? (
                      <div className="chip-row" style={{ gap: '4px', flexShrink: 0 }}>
                        <button
                          type="button"
                          className="mini-chip"
                          onClick={() => setConfirmDelStatusId(null)}
                        >
                          No
                        </button>
                        <button
                          type="button"
                          className="mini-chip danger"
                          onClick={() => {
                            onDeleteStatus?.(st.id);
                            setConfirmDelStatusId(null);
                          }}
                        >
                          Borrar
                        </button>
                      </div>
                    ) : (
                      <div className="chip-row" style={{ gap: '4px', flexShrink: 0 }}>
                        <button
                          type="button"
                          className="mini-chip"
                          aria-label="Editar estado"
                          onClick={() => onOpenStatusesModal?.(st)}
                        >
                          Editar
                        </button>
                        <button
                          type="button"
                          className="mini-chip danger"
                          aria-label="Eliminar estado"
                          onClick={() => setConfirmDelStatusId(st.id)}
                        >
                          🗑
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* Contact statuses */}
            <div className="wa-section-label" style={{ marginTop: '6px' }}>
              Recientes
            </div>
            {contactStatusGroups.length === 0 ? (
              <div className="wa-empty-state" style={{ padding: '26px 16px' }}>
                <p>No hay estados recientes de tus contactos todavía.</p>
              </div>
            ) : (
              contactStatusGroups.map((grp) => (
                <div
                  key={grp.authorId}
                  className="wa-chat-row fino-card-row"
                  onClick={() => onViewStatuses?.(grp.authorId)}
                >
                  <div className="status-ring active-fino fino-squircle">
                    <MiniAvatar
                      profile={{
                        clientId: grp.authorId,
                        name: grp.authorName,
                        avatarData: grp.authorAvatar || '',
                        framePreset: grp.authorFrame || 'none',
                      }}
                      size={46}
                      innerBorderNone
                    />
                  </div>
                  <div className="wa-chat-body">
                    <div className="wa-chat-top">
                      <span className="wa-chat-name">{grp.authorName}</span>
                      <span className="wa-chat-time fino-time-badge">{formatChatTimeShort(grp.lastTs)}</span>
                    </div>
                    <div className="wa-chat-sub">
                      {grp.items.length} actualización{grp.items.length === 1 ? '' : 'es'}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* PANE 3: CONTACTS — Floating Glass Directory Cards */}
      {activeTab === 'contacts' && (
        <div key="pane-contacts" className={`wa-pane wa-pane-enter fino-pane-${slideDir}`}>
          <div className="wa-search-wrap fino-search-wrap">
            <div className="wa-search-bar fino-search-bar">
              <svg viewBox="0 0 24 24">
                <circle cx="11" cy="11" r="8" />
                <line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
              <input
                className="wa-search-input"
                type="search"
                placeholder="Buscar contacto agregado…"
                value={contactsSearch}
                onChange={(e) => setContactsSearch(e.target.value)}
              />
            </div>
          </div>

          <div className="wa-list-scroll wa-chat-list fino-card-list">
            {!filteredContacts.length ? (
              <div className="wa-empty-state fino-empty-state">
                <strong>{friendsList.length ? 'Sin coincidencias' : 'Tu agenda está vacía'}</strong>
                <p>Pulsa el botón <strong>+</strong> en el dock inferior para buscar personas por nombre o ID.</p>
              </div>
            ) : (
              filteredContacts.map((c) => {
                const isOnline = Boolean(directoryPeers.has(c.id) || roomPeers.has(c.id));
                const sub =
                  [
                    c.music?.title ? `🎵 ${c.music.title}` : '',
                    c.game?.name ? `🎮 ${c.game.name}` : '',
                  ]
                    .filter(Boolean)
                    .join(' · ') ||
                  c.bio ||
                  'Disponible en FinoMessage';

                return (
                  <div
                    key={c.id}
                    className="wa-chat-row fino-card-row"
                    onClick={() => onOpenDirectChat(c.id, c.name || 'Amigo')}
                  >
                    <div className="wa-avatar-slot fino-squircle">
                      <MiniAvatar profile={c} size={46} />
                      {isOnline && <span className="wa-avatar-online-dot" />}
                    </div>
                    <div className="wa-chat-body">
                      <div className="wa-chat-top">
                        <span className="wa-chat-name">{c.name || 'Amigo'}</span>
                      </div>
                      <div className="wa-chat-sub">{sub}</div>
                    </div>
                    <div className="wa-contact-btns">
                      <button
                        type="button"
                        className="wa-ghost-icon-btn sm"
                        aria-label="Llamar"
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenDirectChat(c.id, c.name || 'Amigo', 'audio');
                        }}
                      >
                        <svg viewBox="0 0 24 24">
                          <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z" />
                        </svg>
                      </button>
                      <button
                        type="button"
                        className="wa-ghost-icon-btn sm"
                        aria-label="Ver perfil"
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenPeerProfile(c);
                        }}
                      >
                        <svg viewBox="0 0 24 24">
                          <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                          <circle cx="12" cy="7" r="4" />
                        </svg>
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* PANE 4: ROOMS & OFFLINE MODES */}
      {activeTab === 'rooms' && (
        <div
          key="pane-rooms"
          className={`wa-pane wa-pane-enter fino-pane-${slideDir}`}
          style={{ overflowY: 'auto', padding: '4px 12px 90px' }}
        >
          <form className="entry-card liquid-glass" autoComplete="off" onSubmit={handleJoinSubmit}>
            <div className="field-group">
              <div className="field-label-row">
                <span className="field-label">Tipo de conexión</span>
              </div>
              <div className="transport-segment" role="tablist" aria-label="Modo de conexión">
                <button
                  type="button"
                  className={`segment-btn${selectedTransport === 'internet' ? ' active' : ''}`}
                  onClick={() => onSelectTransport('internet')}
                >
                  <svg viewBox="0 0 24 24">
                    <circle cx="12" cy="12" r="9" />
                    <path d="M3 12h18" />
                    <path d="M12 3a14 14 0 0 1 0 18" />
                  </svg>
                  Online
                </button>
                <button
                  type="button"
                  className={`segment-btn${selectedTransport === 'bluetooth' ? ' active' : ''}`}
                  onClick={() => onSelectTransport('bluetooth')}
                >
                  <svg viewBox="0 0 24 24">
                    <polyline points="6.5 6.5 17.5 17.5 12 23 12 1 17.5 6.5 6.5 17.5" />
                  </svg>
                  Bluetooth
                </button>
                <button
                  type="button"
                  className={`segment-btn${selectedTransport === 'hotspot' ? ' active' : ''}`}
                  onClick={() => onSelectTransport('hotspot')}
                >
                  <svg viewBox="0 0 24 24">
                    <path d="M5 12.55a11 11 0 0 1 14.08 0" />
                    <path d="M8.53 16.11a6 6 0 0 1 6.95 0" />
                    <circle cx="12" cy="20" r="1" />
                  </svg>
                  Hotspot
                </button>
              </div>
              <p className="transport-hint">{MODE_HINTS[selectedTransport]}</p>
            </div>

            <div className="field-group">
              <div className="field-label-row">
                <label htmlFor="usernameInput" className="field-label">
                  Tu nombre
                </label>
              </div>
              <input
                id="usernameInput"
                className="glass-input"
                type="text"
                maxLength={28}
                placeholder="Ej. Valentina"
                value={usernameInput}
                onChange={(e) => onChangeUsername(e.target.value)}
              />
            </div>

            <div className="field-group">
              <div className="field-label-row">
                <label htmlFor="roomInput" className="field-label">
                  Código de sala
                </label>
                <button
                  className="ghost-mini-btn"
                  type="button"
                  onClick={handleRandomRoom}
                >
                  Generar código
                </button>
              </div>
              <input
                id="roomInput"
                className="glass-input"
                type="text"
                maxLength={32}
                placeholder="Ej. sala123"
                value={roomInput}
                onChange={(e) => onChangeRoom(e.target.value)}
                required
              />
              <div className="fino-room-presets" aria-label="Salas rápidas">
                {['chill', 'gaming', 'musica', 'noche'].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    className={`fino-room-preset-chip${roomInput === preset ? ' active' : ''}`}
                    onClick={() => onChangeRoom(preset)}
                  >
                    #{preset}
                  </button>
                ))}
              </div>
            </div>

            <button className="btn-primary-glass glass-interactive" type="submit">
              Entrar a la sala
            </button>
          </form>

          <button
            className="entry-social-btn glass-interactive"
            type="button"
            onClick={() => onOpenSocialHub('search')}
          >
            <svg viewBox="0 0 24 24">
              <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
              <circle cx="9" cy="7" r="4" />
              <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
              <path d="M16 3.13a4 4 0 0 1 0 7.75" />
            </svg>
            <span>Buscar Personas · Amigos · Grupos</span>
            {socialCount > 0 && <span className="pill-count-badge">{socialCount}</span>}
          </button>
        </div>
      )}

      {/* FinoMessage Floating Island Glass Command Dock */}
      <div className="fino-dock-wrap">
        <nav className="fino-dock" aria-label="Navegación principal">
          <button
            type="button"
            className={`fino-dock-btn${activeTab === 'chats' ? ' active' : ''}`}
            aria-label="Chats"
            onClick={() => switchTab('chats')}
          >
            <span className="fino-dock-icon">
              <svg viewBox="0 0 24 24">
                <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
              </svg>
              {chatsList.length > 0 && <span className="fino-dock-badge">{chatsList.length}</span>}
            </span>
            <span className="fino-dock-label">Chats</span>
          </button>

          <button
            type="button"
            className={`fino-dock-btn${activeTab === 'statuses' ? ' active' : ''}`}
            aria-label="Estados"
            onClick={() => switchTab('statuses')}
          >
            <span className="fino-dock-icon">
              <svg viewBox="0 0 24 24">
                <circle cx="12" cy="12" r="9" strokeDasharray="16 5" />
                <circle cx="12" cy="12" r="3" />
              </svg>
              {contactStatusGroups.length > 0 && <span className="fino-dock-dot" />}
            </span>
            <span className="fino-dock-label">Estados</span>
          </button>

          <button
            type="button"
            className="fino-dock-fab"
            aria-label={
              activeTab === 'statuses'
                ? 'Publicar estado'
                : activeTab === 'contacts'
                ? 'Buscar o agregar contacto'
                : activeTab === 'rooms'
                ? 'Generar código de sala'
                : 'Nuevo chat'
            }
            onClick={() => {
              if (activeTab === 'statuses') {
                onOpenStatusesModal?.(null);
              } else if (activeTab === 'contacts') {
                onOpenSocialHub('search');
              } else if (activeTab === 'rooms') {
                handleRandomRoom();
                onToast('Código de sala generado');
              } else {
                onOpenSocialHub(friendsList.length ? 'friends' : 'search');
              }
            }}
          >
            <svg key={activeTab} className="fino-fab-svg-swap" viewBox="0 0 24 24">
              {activeTab === 'statuses' ? (
                <>
                  <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                  <circle cx="12" cy="13" r="4" />
                </>
              ) : activeTab === 'rooms' ? (
                <>
                  <path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4" />
                </>
              ) : (
                <>
                  <line x1="12" y1="5" x2="12" y2="19" />
                  <line x1="5" y1="12" x2="19" y2="12" />
                </>
              )}
            </svg>
          </button>

          <button
            type="button"
            className={`fino-dock-btn${activeTab === 'contacts' ? ' active' : ''}`}
            aria-label="Contactos"
            onClick={() => switchTab('contacts')}
          >
            <span className="fino-dock-icon">
              <svg viewBox="0 0 24 24">
                <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                <circle cx="9" cy="7" r="4" />
                <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
                <path d="M16 3.13a4 4 0 0 1 0 7.75" />
              </svg>
            </span>
            <span className="fino-dock-label">Gente</span>
          </button>

          <button
            type="button"
            className={`fino-dock-btn${activeTab === 'rooms' ? ' active' : ''}`}
            aria-label="Salas"
            onClick={() => switchTab('rooms')}
          >
            <span className="fino-dock-icon">
              <svg viewBox="0 0 24 24">
                <path d="M5 12.55a11 11 0 0 1 14.08 0" />
                <path d="M8.53 16.11a6 6 0 0 1 6.95 0" />
                <circle cx="12" cy="20" r="1" />
              </svg>
            </span>
            <span className="fino-dock-label">Salas</span>
          </button>
        </nav>
      </div>
    </section>
  );
};
