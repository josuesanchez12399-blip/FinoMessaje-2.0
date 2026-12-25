import React, { useEffect, useMemo, useRef } from 'react';
import type { FramePreset, ProfileData } from '../types';
import { dataUrlToBlobUrl } from '../utils/media';

interface AvatarLike {
  name?: string;
  avatarData?: string;
  avatarIsVideo?: boolean;
  avatarPulse?: boolean;
  framePreset?: FramePreset;
  customFrameColor?: string;
  customFrameStyle?: 'solid' | 'double' | 'dashed';
  customFrameWidth?: string;
  customFrameImg?: string;
}

function getFrameClass(profile: AvatarLike): string {
  const preset = profile.framePreset || 'none';
  if (preset === 'custom') {
    return profile.customFrameImg ? 'frame-none' : 'frame-custom-style';
  }
  return `frame-${preset}`;
}

function getFrameVars(profile: AvatarLike): React.CSSProperties | undefined {
  if (profile.framePreset === 'custom' && !profile.customFrameImg) {
    return {
      '--cf-color': profile.customFrameColor || '#f5f5f7',
      '--cf-style': profile.customFrameStyle || 'solid',
      '--cf-width': profile.customFrameWidth || '4px',
    } as React.CSSProperties;
  }
  return undefined;
}

export const MiniAvatar: React.FC<{
  profile: AvatarLike | Partial<ProfileData>;
  size?: number;
  videoUrl?: string;
  pauseVideos?: boolean;
  innerBorderNone?: boolean;
}> = ({ profile, size = 34, videoUrl, pauseVideos = false, innerBorderNone = false }) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const initial = (profile.name || 'F').trim()[0]?.toUpperCase() || 'F';
  const frameClass = getFrameClass(profile);
  const frameStyle: React.CSSProperties = {
    width: `${size}px`,
    height: `${size}px`,
    ...getFrameVars(profile),
  };

  const isDataVideo = Boolean(profile.avatarData && profile.avatarData.startsWith('data:video/'));
  const resolvedVideoUrl = useMemo(() => {
    if (videoUrl) return videoUrl;
    if (isDataVideo && profile.avatarData) return dataUrlToBlobUrl(profile.avatarData);
    return '';
  }, [isDataVideo, profile.avatarData, videoUrl]);
  const showVideo = Boolean((profile.avatarIsVideo || isDataVideo) && resolvedVideoUrl);

  useEffect(() => {
    const v = videoRef.current;
    if (!v || !showVideo) return;
    if (pauseVideos) {
      try {
        v.pause();
      } catch {
        // ignore
      }
    } else {
      v.play().catch(() => {});
    }
  }, [pauseVideos, showVideo, resolvedVideoUrl]);

  return (
    <span className={`mini-avatar-wrap ${frameClass}`} style={frameStyle}>
      <span
        className="mini-avatar-circle"
        style={innerBorderNone ? { border: 'none' } : undefined}
      >
        {showVideo ? (
          <video ref={videoRef} src={resolvedVideoUrl} autoPlay loop muted playsInline />
        ) : profile.avatarData ? (
          <img src={profile.avatarData} alt={profile.name || 'Avatar'} loading="lazy" decoding="async" />
        ) : (
          initial
        )}
      </span>
      {profile.framePreset === 'crown' && (
        <span className="avatar-crown-badge" aria-hidden="true">
          <svg viewBox="0 0 24 18" width="14" height="11">
            <path
              d="M2 15L4 4l5 5 3-7 3 7 5-5 2 11z"
              fill="#f5f5f7"
              stroke="#141416"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
          </svg>
        </span>
      )}
      {profile.framePreset === 'custom' && profile.customFrameImg && (
        <img
          className="avatar-frame-overlay-img"
          src={profile.customFrameImg}
          alt=""
        />
      )}
    </span>
  );
};

export const ProfileAvatar: React.FC<{
  profile: AvatarLike | Partial<ProfileData>;
  videoUrl?: string;
  pauseVideos?: boolean;
}> = ({ profile, videoUrl, pauseVideos = false }) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const initial = (profile.name || 'F').trim()[0]?.toUpperCase() || 'F';
  const frameClass = getFrameClass(profile);
  const frameVars = getFrameVars(profile);
  const isDataVideo = Boolean(profile.avatarData && profile.avatarData.startsWith('data:video/'));
  const resolvedVideoUrl = useMemo(() => {
    if (videoUrl) return videoUrl;
    if (isDataVideo && profile.avatarData) return dataUrlToBlobUrl(profile.avatarData);
    return '';
  }, [isDataVideo, profile.avatarData, videoUrl]);
  const showVideo = Boolean((profile.avatarIsVideo || isDataVideo) && resolvedVideoUrl);

  useEffect(() => {
    const v = videoRef.current;
    if (!v || !showVideo) return;
    if (pauseVideos) {
      try {
        v.pause();
      } catch {
        // ignore
      }
    } else {
      v.play().catch(() => {});
    }
  }, [pauseVideos, showVideo, resolvedVideoUrl]);

  return (
    <div className={`profile-avatar-wrap ${frameClass}`} style={frameVars}>
      <div
        className={`profile-avatar-frame${profile.avatarPulse ? ' anim-avatar-pulse' : ''}`}
      >
        {showVideo ? (
          <video ref={videoRef} src={resolvedVideoUrl} autoPlay loop muted playsInline />
        ) : profile.avatarData ? (
          <img src={profile.avatarData} alt="Avatar" />
        ) : (
          <span>{initial}</span>
        )}
      </div>
      {profile.framePreset === 'crown' && (
        <span className="avatar-crown-badge" aria-hidden="true">
          <svg viewBox="0 0 24 18" width="22" height="16">
            <path
              d="M2 15L4 4l5 5 3-7 3 7 5-5 2 11z"
              fill="#f5f5f7"
              stroke="#141416"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
          </svg>
        </span>
      )}
      {profile.framePreset === 'custom' && profile.customFrameImg && (
        <img
          className="avatar-frame-overlay-img"
          src={profile.customFrameImg}
          alt=""
        />
      )}
    </div>
  );
};
