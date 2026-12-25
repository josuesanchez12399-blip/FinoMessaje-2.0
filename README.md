# FinoMessage (React + Vite)

Minimalist monochrome Liquid Glass messaging & WebRTC calling web application powered by MQTT, Gun.js, ntfy.sh, and PeerJS.

## Features Preserved

- **Entry Hub & Navigation**: Chats, Contacts, and Rooms/Network tabs with responsive mobile single-screen view and desktop split-pane layout (`>= 960px`).
- **Global & Local Mesh Messaging**:
  - **Online Global**: Real-time messaging, history sync, delete-for-all, pinned messages, replies, forwarding, and favorites via MQTT + Gun.js + PeerJS DataConnections + ntfy.sh fallback.
  - **Hotspot / Bluetooth Mesh**: Hotspot uses room signaling + local tab mesh (`BroadcastChannel`) to connect across phones on the same Hotspot or tabs; Bluetooth uses local tab mesh.
- **Rich Media & Voice Notes**: Image gallery & camera upload with compression, image lightbox, `MediaRecorder` voice notes + audio file attachment with custom playback scrubber.
- **WebRTC Audio & Video Calls**: PeerJS MediaConnections and direct `RTCPeerConnection` fallback with static, animated, and custom photo/video call wallpapers.
- **Offline Sticker Studio & Action Sheet**: 256x256 canvas sticker creator (rounded, circle, heart, full clip shapes, chroma background removal, white outline, text overlay), PNG export, and persistent IndexedDB sticker pack.
- **Offline Profile & Community Hub**: Custom banners/avatars (static, GIF, video, animated presets), 7 avatar frame styles, manual music & game activity status, global directory, friends list, direct messages, and group invitations.
- **Audio & Performance**: WebAudio ambient music synthesizer (`chess`, `bistro`, `lounge`, `rain_piano` + custom offline audio) with automatic call/voice audio focus ducking, light/dark themes, 11 low-end 60Hz graphics optimizations, and draggable interactive **Pou** assistant.

## Development

```bash
npm install
npm run dev
```

Build for production:

```bash
npm run lint
npm run build
```
