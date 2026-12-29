import { createPlayerSnapshot } from "./coop-snapshot.js";

const ICE_CONFIG = {
  iceServers: [{ urls: "stun:stun.l.google.com:19302" }]
};

export const coopState = {
  role: null,
  status: "idle",
  localCode: "",
  remoteSnapshot: null,
  pending: null, // combat proposé ou accepté, en attente du premier état : { kind, id }
  error: ""
};

let peerConnection = null;
let dataChannel = null;
let customSender = null;

/** Un gestionnaire par type de message reçu, enregistré par les règles des combats à deux. */
const handlers = {};
let statusListener = null;
let closeListener = null;

export function registerCoopHandlers({ onStatusChange, onClose, ...messages }) {
  Object.assign(handlers, messages);
  statusListener = onStatusChange || statusListener;
  closeListener = onClose || closeListener;
}

function emitStatusChange() {
  statusListener?.(coopState);
}

function bytesToBase64(bytes) {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToBytes(b64) {
  const binary = atob(b64.trim());
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function transformBytes(bytes, mode) {
  const StreamCtor = mode === "compress" ? globalThis.CompressionStream : globalThis.DecompressionStream;
  if (typeof StreamCtor !== "function") return null;
  const stream = new Blob([bytes]).stream().pipeThrough(new StreamCtor("deflate-raw"));
  const buf = await new Response(stream).arrayBuffer();
  return new Uint8Array(buf);
}

export async function encodeCoopPayload(payload) {
  const raw = new TextEncoder().encode(JSON.stringify(payload));
  try {
    const compressed = await transformBytes(raw, "compress");
    if (compressed && compressed.length < raw.length) {
      const out = new Uint8Array(compressed.length + 1);
      out[0] = 1;
      out.set(compressed, 1);
      return bytesToBase64(out);
    }
  } catch {
    // Fallback to uncompressed UTF-8 payload
  }
  const out = new Uint8Array(raw.length + 1);
  out[0] = 0;
  out.set(raw, 1);
  return bytesToBase64(out);
}

export async function decodeCoopPayload(code) {
  const bytes = base64ToBytes(String(code || ""));
  if (bytes.length < 2) throw new Error("Code Coop invalide.");
  const flag = bytes[0];
  const body = bytes.subarray(1);
  let raw = body;
  if (flag === 1) {
    raw = await transformBytes(body, "decompress");
    if (!raw) throw new Error("Décompression Coop indisponible dans ce navigateur.");
  }
  return JSON.parse(new TextDecoder().decode(raw));
}

function waitForIceGathering(pc, timeoutMs = 1200) {
  if (pc.iceGatheringState === "complete") return Promise.resolve();
  return new Promise(resolve => {
    let settled = false;
    let candidateTimer = null;
    const done = () => {
      if (settled) return;
      settled = true;
      pc.removeEventListener("icegatheringstatechange", onState);
      pc.removeEventListener("icecandidate", onCandidate);
      clearTimeout(timer);
      clearTimeout(candidateTimer);
      resolve();
    };
    const onState = () => {
      if (pc.iceGatheringState === "complete") done();
    };
    const onCandidate = ev => {
      if (!ev.candidate) return done();
      if (!candidateTimer) {
        candidateTimer = setTimeout(done, 300);
      }
    };
    const timer = setTimeout(done, timeoutMs);
    pc.addEventListener("icegatheringstatechange", onState);
    pc.addEventListener("icecandidate", onCandidate);
  });
}

function wireDataChannel(channel) {
  dataChannel = channel;
  channel.onopen = () => {
    coopState.status = "connected";
    coopState.error = "";
    const snap = createPlayerSnapshot();
    if (snap) sendCoopMessage({ type: "HELLO", snapshot: snap });
    emitStatusChange();
  };
  channel.onclose = () => {
    if (coopState.status === "connected") {
      coopState.status = "idle";
      coopState.role = null;
      closeListener?.();
      emitStatusChange();
    }
  };
  channel.onmessage = ev => {
    handleCoopMessage(ev.data);
  };
}

export function disconnectCoop() {
  try {
    dataChannel?.close();
  } catch { /* noop */ }
  try {
    peerConnection?.close();
  } catch { /* noop */ }
  dataChannel = null;
  peerConnection = null;
  customSender = null;
  coopState.role = null;
  coopState.status = "idle";
  coopState.localCode = "";
  coopState.remoteSnapshot = null;
  coopState.error = "";
  coopState.pending = null;
  closeListener?.();
  emitStatusChange();
}

export async function createHostSession() {
  disconnectCoop();
  if (typeof RTCPeerConnection !== "function") {
    coopState.status = "error";
    coopState.error = "WebRTC indisponible dans ce navigateur.";
    emitStatusChange();
    return null;
  }
  coopState.role = "host";
  coopState.status = "creating";
  coopState.error = "";
  emitStatusChange();

  try {
    const pc = new RTCPeerConnection(ICE_CONFIG);
    peerConnection = pc;
    const dc = pc.createDataChannel("retry-coop", { ordered: true });
    wireDataChannel(dc);
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    await waitForIceGathering(pc, 1200);
    coopState.localCode = await encodeCoopPayload({
      v: 1,
      sdp: pc.localDescription,
      snap: createPlayerSnapshot()
    });
    coopState.status = "waiting-answer";
    emitStatusChange();
    return coopState.localCode;
  } catch (err) {
    coopState.status = "error";
    coopState.error = err?.message || "Impossible de créer le salon Coop.";
    emitStatusChange();
    return null;
  }
}

export async function acceptGuestAnswer(answerCode) {
  if (!peerConnection || coopState.role !== "host") {
    throw new Error("Aucun salon hôte actif.");
  }
  const payload = await decodeCoopPayload(answerCode);
  if (payload?.sdp?.type !== "answer") {
    throw new Error("Code réponse invalide.");
  }
  coopState.remoteSnapshot = payload.snap || null;
  await peerConnection.setRemoteDescription(payload.sdp);
  if (dataChannel?.readyState === "open") {
    coopState.status = "connected";
  }
  emitStatusChange();
}

export async function joinHostSession(offerCode) {
  disconnectCoop();
  if (typeof RTCPeerConnection !== "function") {
    coopState.status = "error";
    coopState.error = "WebRTC indisponible dans ce navigateur.";
    emitStatusChange();
    return null;
  }
  const payload = await decodeCoopPayload(offerCode);
  if (payload?.sdp?.type !== "offer") {
    throw new Error("Code d'offre invalide.");
  }
  coopState.role = "guest";
  coopState.status = "joining";
  coopState.remoteSnapshot = payload.snap || null;
  coopState.error = "";
  emitStatusChange();

  const pc = new RTCPeerConnection(ICE_CONFIG);
  peerConnection = pc;
  pc.ondatachannel = ev => wireDataChannel(ev.channel);
  await pc.setRemoteDescription(payload.sdp);
  const answer = await pc.createAnswer();
  await pc.setLocalDescription(answer);
  await waitForIceGathering(pc, 1200);
  coopState.localCode = await encodeCoopPayload({
    v: 1,
    sdp: pc.localDescription,
    snap: createPlayerSnapshot()
  });
  if (coopState.status !== "connected") {
    coopState.status = "waiting-connect";
  }
  emitStatusChange();
  return coopState.localCode;
}

export function isCoopConnected() {
  return coopState.status === "connected" && Boolean(coopState.remoteSnapshot);
}

export function sendCoopMessage(msg) {
  if (typeof customSender === "function") {
    customSender(msg);
    return true;
  }
  if (dataChannel && dataChannel.readyState === "open") {
    dataChannel.send(JSON.stringify(msg));
    return true;
  }
  return false;
}

export function sendCoopState(combatObj) {
  if (!combatObj?.isCoop || coopState.role !== "host" || !isCoopConnected()) return false;
  return sendCoopMessage({ type: "STATE", combat: combatObj });
}

export function handleCoopMessage(rawOrObj) {
  const msg = typeof rawOrObj === "string" ? JSON.parse(rawOrObj) : rawOrObj;
  if (!msg || typeof msg !== "object") return;
  if (msg.type === "HELLO" && msg.snapshot) {
    coopState.remoteSnapshot = msg.snapshot;
    emitStatusChange();
    return;
  }
  if (Object.hasOwn(handlers, msg.type)) handlers[msg.type](msg);
}

export function setCoopTestTransport({ role, remoteSnapshot = null, send = null } = {}) {
  coopState.role = role || null;
  coopState.status = role ? "connected" : "idle";
  coopState.remoteSnapshot = remoteSnapshot;
  coopState.error = "";
  customSender = send;
  emitStatusChange();
}
